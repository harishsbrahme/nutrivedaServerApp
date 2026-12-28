import { updateKitchen } from "../daos/kitchen.dao.js";
import type { Kitchen } from "../models/kitchen.model.js";
import type { ItemDiet, Localized } from "../models/masterMenu.model.js";
import { PLAN_DIETS, PLAN_SHIFTS, planKey, type MenuPlan, type PlanAddon, type PlanDiet, type PlanSpecial } from "../models/menuPlan.model.js";
import { badRequest, notFound } from "../utils/http-error.js";
import { asBody, requireNumber, requireOneOf } from "../utils/validators.js";
import { getKitchenForOwner } from "./kitchen.service.js";
import { getMasterMenu, type MasterMenu } from "./masterMenu.service.js";

const MAX_PRICE = 5000;
const MAX_PIECES = 20;
const MAX_SPECIALS = 10;

const fitsDiet = (item: ItemDiet, diet: PlanDiet) => item === "both" || item === diet;

const servesNonVeg = (kitchen: Kitchen) => kitchen.foodType === "both" || !!kitchen.profile?.foodTypes.includes("nonVeg");

const asRecord = (value: unknown, field: string): Record<string, unknown> => {
    if (value === undefined || value === null) return {};
    if (typeof value !== "object" || Array.isArray(value)) throw badRequest(`${field} is not valid`, { field });
    return value as Record<string, unknown>;
};

const toWhole = (value: unknown, field: string, min: number, max: number) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
        throw badRequest(`${field} must be a whole number from ${min} to ${max}`, { field });
    }
    return number;
};

/** How many items of a tick-list section must be offered: the package rule, or fewer when the menu has fewer. */
export const requiredPicks = (picks: Record<string, number>, sectionId: number, available: number) => {
    const wanted = picks[String(sectionId)];
    return wanted ? Math.min(wanted, available) : undefined;
};

export const listPlans = async (ownerId: number) => (await getKitchenForOwner(ownerId)).menuPlans ?? [];

export const savePlan = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const kitchen = await getKitchenForOwner(ownerId);
    const master = await getMasterMenu(true);

    const shift = requireOneOf(body, "shift", PLAN_SHIFTS);
    const diet = requireOneOf(body, "diet", PLAN_DIETS);
    if (diet === "nonVeg" && !servesNonVeg(kitchen)) throw badRequest("This kitchen does not serve non-veg", { field: "diet" });
    const packageId = Number(body.packageId);
    const pack = master.packages.find((entry) => entry.id === packageId);
    if (!pack) throw badRequest("Pick a meal package", { field: "packageId" });

    const picked = asRecord(body.selections, "selections");
    const counts = asRecord(body.quantities, "quantities");
    const selections: Record<string, number[]> = {};
    const quantities: Record<string, number> = {};
    for (const section of master.sections) {
        const items = section.items.filter((item) => fitsDiet(item.diet, diet));
        if (section.mode === "choose") {
            const ids = [...new Set(asArray(picked[String(section.id)]).map(Number))];
            if (ids.some((id) => !items.some((item) => item.id === id))) {
                throw badRequest(`${section.name.en} has an item that is not on the menu`, { field: "selections" });
            }
            const required = requiredPicks(pack.picks, section.id, items.length);
            if (required !== undefined && ids.length !== required) {
                throw badRequest(`Select ${required} items in ${section.name.en}`, { field: "selections" });
            }
            if (ids.length > 0) selections[String(section.id)] = ids;
        } else {
            for (const item of items) {
                const pieces = toWhole(counts[String(item.id)] ?? 0, "quantities", 0, MAX_PIECES);
                if (pieces > 0) quantities[String(item.id)] = pieces;
            }
        }
    }
    if (Object.keys(selections).length + Object.keys(quantities).length === 0) {
        throw badRequest("Add at least one item to the meal", { field: "selections" });
    }

    const price = requireNumber(body, "price", 1);
    if (price > MAX_PRICE) throw badRequest(`Price can be at most ₹${MAX_PRICE}`, { field: "price" });

    const addons = parseAddons(body.addons, master, diet);
    const specials = parseSpecials(body.specials);

    const existing = (kitchen.menuPlans ?? []).find((entry) => entry.key === planKey(shift, diet, packageId));
    const plan: MenuPlan = { key: planKey(shift, diet, packageId), shift, diet, packageId, selections, quantities, price, active: existing?.active ?? true, addons, specials };
    const menuPlans = [...(kitchen.menuPlans ?? []).filter((existing) => existing.key !== plan.key), plan];
    return updateKitchen(kitchen.id, { menuPlans, menuPublished: true });
};

/** Switches a menu on or off without losing it. */
export const setPlanActive = async (ownerId: number, key: string, input: unknown) => {
    const active = asBody(input).active;
    if (typeof active !== "boolean") throw badRequest("active must be true or false", { field: "active" });
    const kitchen = await getKitchenForOwner(ownerId);
    const plans = kitchen.menuPlans ?? [];
    if (!plans.some((plan) => plan.key === key)) throw notFound("Menu not found");
    return updateKitchen(kitchen.id, { menuPlans: plans.map((plan) => (plan.key === key ? { ...plan, active } : plan)) });
};

export const deletePlan = async (ownerId: number, key: string) => {
    const kitchen = await getKitchenForOwner(ownerId);
    const plans = kitchen.menuPlans ?? [];
    if (!plans.some((plan) => plan.key === key)) throw notFound("Menu not found");
    const menuPlans = plans.filter((plan) => plan.key !== key);
    return updateKitchen(kitchen.id, { menuPlans, menuPublished: menuPlans.length > 0 });
};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const parseAddons = (value: unknown, master: MasterMenu, diet: PlanDiet): PlanAddon[] => {
    const seen = new Set<string>();
    return asArray(value).map((entry) => {
        const row = asRecord(entry, "addons");
        const ref = typeof row.ref === "string" ? row.ref : "";
        const [kind, rawId] = ref.split(":");
        const id = Number(rawId);
        const valid =
            kind === "item"
                ? master.sections.some((section) => section.mode === "quantity" && section.addon && section.items.some((item) => item.id === id && fitsDiet(item.diet, diet)))
                : kind === "section"
                  ? master.sections.some((section) => section.mode === "choose" && section.addon && section.id === id)
                  : false;
        if (!valid || seen.has(ref)) throw badRequest("An extra is not on the menu", { field: "addons" });
        seen.add(ref);
        const price = Number(row.price);
        if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) throw badRequest("Extra price is not valid", { field: "addons" });
        return {
            ref,
            enabled: row.enabled === true,
            qty: kind === "item" ? toWhole(row.qty ?? 1, "addons", 1, MAX_PIECES) : 1,
            price,
        };
    });
};

const parseSpecials = (value: unknown): PlanSpecial[] => {
    const specials = asArray(value).map((entry) => {
        const row = asRecord(entry, "specials");
        const name = typeof row.name === "string" ? row.name.trim() : "";
        if (name.length < 2 || name.length > 40) throw badRequest("A special dish needs a name of 2 to 40 letters", { field: "specials" });
        return { name, recommended: row.recommended === true };
    });
    const unique = specials.filter((special, index) => specials.findIndex((other) => other.name.toLowerCase() === special.name.toLowerCase()) === index);
    if (unique.length > MAX_SPECIALS) throw badRequest(`Add at most ${MAX_SPECIALS} special dishes`, { field: "specials" });
    return unique;
};

/** A plan the way a customer sees it: names instead of ids, only what is still on the master menu. */
export const toPublicPlans = (kitchen: Kitchen, master: MasterMenu) =>
    (kitchen.menuPlans ?? []).filter((plan) => plan.active !== false).flatMap((plan) => {
        const pack = master.packages.find((entry) => entry.id === plan.packageId);
        if (!pack) return [];
        const sections = master.sections.flatMap((section) => {
            const items =
                section.mode === "choose"
                    ? section.items.filter((item) => plan.selections[String(section.id)]?.includes(item.id))
                    : section.items.filter((item) => (plan.quantities[String(item.id)] ?? 0) > 0);
            return items.length
                ? [
                      {
                          id: section.id,
                          name: section.name,
                          mode: section.mode,
                          items: items.map((item) => ({ id: item.id, name: item.name, ...(section.mode === "quantity" ? { qty: plan.quantities[String(item.id)] } : {}) })),
                      },
                  ]
                : [];
        });
        const addons = plan.addons.flatMap((addon) => {
            if (!addon.enabled) return [];
            const [kind, rawId] = addon.ref.split(":");
            const id = Number(rawId);
            const name: Localized | undefined =
                kind === "item"
                    ? master.sections.flatMap((section) => section.items).find((item) => item.id === id)?.name
                    : master.sections.find((section) => section.id === id)?.name;
            return name ? [{ ref: addon.ref, name, qty: addon.qty, price: addon.price }] : [];
        });
        return [{ key: plan.key, shift: plan.shift, diet: plan.diet, package: { id: pack.id, name: pack.name }, price: plan.price, sections, addons, specials: plan.specials }];
    });
