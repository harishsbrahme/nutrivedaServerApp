import type { Model } from "mongoose";
import { CatalogModel } from "../models/catalog.schema.js";
import {
    DEFAULT_PACKAGES,
    DEFAULT_SECTIONS,
    ITEM_DIETS,
    SECTION_MODES,
    type ItemDiet,
    type Localized,
    type MealPackage,
    type MenuItem,
    type MenuSection,
} from "../models/masterMenu.model.js";
import { MealPackageModel, MenuItemModel, MenuSectionModel } from "../models/masterMenu.schema.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { asBody, requireOneOf, requireString } from "../utils/validators.js";
import { cached, clearCache } from "./cache.service.js";

const SEEDED_KEY = "master-menu-seeded";
const projection = { _id: 0, __v: 0, createdAt: 0, updatedAt: 0 };

const nextId = async (model: Model<any>) => {
    const last = await model.findOne().sort({ id: -1 }).select({ id: 1 }).lean<{ id: number }>();
    return (last?.id ?? 0) + 1;
};

/** Writes the starter menu once, so a fresh database is usable. Deleting everything later does not bring it back. */
const seedOnce = async () => {
    const previous = await CatalogModel.findOneAndUpdate(
        { key: SEEDED_KEY },
        { $setOnInsert: { key: SEEDED_KEY, data: true } },
        { upsert: true, new: false },
    );
    if (previous) return;

    let sabjiId = 0;
    for (const [index, seed] of DEFAULT_SECTIONS.entries()) {
        const sectionId = await nextId(MenuSectionModel);
        if (index === 0) sabjiId = sectionId;
        await MenuSectionModel.create({ id: sectionId, name: seed.name, mode: seed.mode, addon: seed.addon, position: index, active: true });
        let itemId = await nextId(MenuItemModel);
        await MenuItemModel.insertMany(
            seed.items.map(([name, diet], position) => ({ id: itemId++, sectionId, name, diet, position, active: true })),
        );
    }
    for (const [index, seed] of DEFAULT_PACKAGES.entries()) {
        await MealPackageModel.create({
            id: await nextId(MealPackageModel),
            name: seed.name,
            picks: { [String(sabjiId)]: seed.sabjiPicks },
            position: index,
            active: true,
        });
    }
};

/** The admin may leave Hindi or Marathi empty; the apps then show the English name. */
const named = (name: Localized): Localized => ({ en: name.en, hi: name.hi || name.en, mr: name.mr || name.en });

export interface MasterMenu {
    sections: Array<MenuSection & { items: MenuItem[] }>;
    packages: MealPackage[];
}

const loadMasterMenu = async (activeOnly: boolean): Promise<MasterMenu> => {
    await seedOnce();
    const filter = activeOnly ? { active: true } : {};
    const [sections, items, packages] = await Promise.all([
        MenuSectionModel.find(filter, projection).sort({ position: 1, id: 1 }).lean<MenuSection[]>(),
        MenuItemModel.find(filter, projection).sort({ position: 1, id: 1 }).lean<MenuItem[]>(),
        MealPackageModel.find(filter, projection).sort({ position: 1, id: 1 }).lean<MealPackage[]>(),
    ]);
    const shape = <T extends { name: Localized }>(entry: T): T => ({ ...entry, name: named(entry.name) });
    return {
        sections: sections.map((section) => ({
            ...shape(section),
            items: items.filter((item) => item.sectionId === section.id).map(shape),
        })),
        packages: packages.map(shape),
    };
};

/** `activeOnly` is what the chef and customer apps get (kept for 5 minutes); the admin always sees everything fresh. */
export const getMasterMenu = (activeOnly: boolean): Promise<MasterMenu> =>
    activeOnly ? cached("master-menu", 300, () => loadMasterMenu(true)) : loadMasterMenu(false);

const parseName = (body: Record<string, unknown>): Localized => {
    const source = asBody(body.name);
    const text = (field: "hi" | "mr") => (typeof source[field] === "string" ? (source[field] as string).trim() : "");
    return { en: requireString(source, "en", 2), hi: text("hi"), mr: text("mr") };
};

const parsePosition = (body: Record<string, unknown>, fallback: number) => {
    const value = Number(body.position);
    return body.position !== undefined && Number.isFinite(value) ? value : fallback;
};

const toPlain = (doc: { toObject: () => Record<string, unknown> }) => {
    const { _id, __v, createdAt, updatedAt, ...plain } = doc.toObject();
    return plain;
};

const sectionFields = (input: unknown) => {
    const body = asBody(input);
    return {
        name: parseName(body),
        mode: requireOneOf(body, "mode", SECTION_MODES),
        addon: body.addon === true,
        active: body.active !== false,
    };
};

export const createSection = async (input: unknown) => {
    await seedOnce();
    const body = asBody(input);
    const fields = sectionFields(body);
    const id = await nextId(MenuSectionModel);
    const section = toPlain(await MenuSectionModel.create({ id, ...fields, position: parsePosition(body, id) }));
    await clearCache("master-menu", "kitchen");
    return section;
};

export const updateSection = async (id: number, input: unknown) => {
    const body = asBody(input);
    const section = await MenuSectionModel.findOneAndUpdate(
        { id },
        { ...sectionFields(body), ...(body.position !== undefined ? { position: parsePosition(body, 0) } : {}) },
        { new: true, projection },
    ).lean();
    if (!section) throw notFound("Section not found");
    await clearCache("master-menu", "kitchen");
    return section;
};

/** Deleting a section removes its items and the package rules that mention it. */
export const deleteSection = async (id: number) => {
    if (!(await MenuSectionModel.findOneAndDelete({ id }))) throw notFound("Section not found");
    await MenuItemModel.deleteMany({ sectionId: id });
    await MealPackageModel.updateMany({}, { $unset: { [`picks.${id}`]: "" } });
    await clearCache("master-menu", "kitchen");
};

const itemFields = (input: unknown) => {
    const body = asBody(input);
    return { name: parseName(body), diet: requireOneOf(body, "diet", ITEM_DIETS) as ItemDiet, active: body.active !== false };
};

const sameName = (name: string) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

const sectionIdFrom = async (value: unknown) => {
    const id = Number(value);
    if (!Number.isInteger(id) || !(await MenuSectionModel.exists({ id }))) {
        throw badRequest("Pick a section for this item", { field: "sectionId" });
    }
    return id;
};

export const createItem = async (input: unknown) => {
    await seedOnce();
    const body = asBody(input);
    const sectionId = await sectionIdFrom(body.sectionId);
    const fields = itemFields(body);
    if (await MenuItemModel.exists({ sectionId, "name.en": sameName(fields.name.en) })) {
        throw conflict("This item is already in the section");
    }
    const id = await nextId(MenuItemModel);
    const item = toPlain(await MenuItemModel.create({ id, sectionId, ...fields, position: parsePosition(body, id) }));
    await clearCache("master-menu", "kitchen");
    return item;
};

export const updateItem = async (id: number, input: unknown) => {
    const body = asBody(input);
    const current = await MenuItemModel.findOne({ id }).lean<MenuItem>();
    if (!current) throw notFound("Item not found");
    const sectionId = body.sectionId === undefined ? current.sectionId : await sectionIdFrom(body.sectionId);
    const fields = itemFields(body);
    const duplicate = await MenuItemModel.exists({ id: { $ne: id }, sectionId, "name.en": sameName(fields.name.en) });
    if (duplicate) throw conflict("This item is already in the section");
    const item = await MenuItemModel.findOneAndUpdate({ id }, { sectionId, ...fields }, { new: true, projection }).lean();
    await clearCache("master-menu", "kitchen");
    return item;
};

export const deleteItem = async (id: number) => {
    if (!(await MenuItemModel.findOneAndDelete({ id }))) throw notFound("Item not found");
    await clearCache("master-menu", "kitchen");
};

const packageFields = async (input: unknown) => {
    const body = asBody(input);
    const picksInput = body.picks === undefined ? {} : asBody(body.picks);
    const picks: Record<string, number> = {};
    for (const [sectionId, count] of Object.entries(picksInput)) {
        const section = Number.isInteger(Number(sectionId)) ? await MenuSectionModel.findOne({ id: Number(sectionId) }).lean<MenuSection>() : null;
        if (!section || section.mode !== "choose") throw badRequest("Item counts can only be set for tick-list sections", { field: "picks" });
        const number = Number(count);
        if (!Number.isInteger(number) || number < 0 || number > 50) throw badRequest("Item count must be between 0 and 50", { field: "picks" });
        if (number > 0) picks[sectionId] = number;
    }
    return { name: parseName(body), picks, active: body.active !== false };
};

export const createPackage = async (input: unknown) => {
    await seedOnce();
    const body = asBody(input);
    const fields = await packageFields(body);
    const id = await nextId(MealPackageModel);
    const pack = toPlain(await MealPackageModel.create({ id, ...fields, position: parsePosition(body, id) }));
    await clearCache("master-menu", "kitchen");
    return pack;
};

export const updatePackage = async (id: number, input: unknown) => {
    const body = asBody(input);
    const pack = await MealPackageModel.findOneAndUpdate(
        { id },
        { ...(await packageFields(body)), ...(body.position !== undefined ? { position: parsePosition(body, 0) } : {}) },
        { new: true, projection },
    ).lean();
    if (!pack) throw notFound("Package not found");
    await clearCache("master-menu", "kitchen");
    return pack;
};

export const deletePackage = async (id: number) => {
    if (!(await MealPackageModel.findOneAndDelete({ id }))) throw notFound("Package not found");
    await clearCache("master-menu", "kitchen");
};
