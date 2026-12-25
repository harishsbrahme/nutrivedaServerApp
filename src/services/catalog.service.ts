import { CatalogModel } from "../models/catalog.schema.js";
import { DEFAULT_CATALOG, type Catalog, type Localized } from "../models/catalog.model.js";
import { badRequest } from "../utils/http-error.js";
import { asBody } from "../utils/validators.js";
import { cached, clearCache } from "./cache.service.js";

const KEY = "default";

export const getCatalog = (): Promise<Catalog> =>
    cached("catalog", 300, async () => {
        const saved = await CatalogModel.findOneAndUpdate(
            { key: KEY },
            { $setOnInsert: { key: KEY, data: DEFAULT_CATALOG } },
            { new: true, upsert: true },
        ).lean<{ data: Catalog }>();
        return saved!.data;
    });

const isLocalized = (value: unknown): value is Localized => {
    const label = value as Localized | undefined;
    return !!label && [label.en, label.hi, label.mr].every((text) => typeof text === "string" && text.trim() !== "");
};

const isOption = (item: any) => typeof item?.key === "string" && item.key.trim() !== "" && isLocalized(item.label);

const assertList = (value: unknown, field: string, check: (item: any) => boolean) => {
    if (!Array.isArray(value) || value.length === 0 || !value.every(check)) {
        throw badRequest(`${field} is not valid. Fill every name in all three languages.`, { field });
    }
};

export const saveCatalog = async (input: unknown): Promise<Catalog> => {
    const body = asBody(input) as unknown as Catalog;
    assertList(body.deliveryDistancesKm, "deliveryDistancesKm", (n) => typeof n === "number" && n > 0);
    assertList(body.foodTypes, "foodTypes", (item) => isOption(item) && Number(item.defaultPrice) > 0);
    assertList(body.cookingStyles, "cookingStyles", isOption);
    assertList(body.meals, "meals", isOption);
    assertList(body.dishes?.veg, "vegDishes", isLocalized);
    assertList(body.dishes?.nonVeg, "nonVegDishes", isLocalized);
    assertList(body.specialities, "specialities", isLocalized);
    const { min, max, step } = body.capacity ?? {};
    if (!(min > 0 && max >= min && step > 0)) {
        throw badRequest("Capacity limits are not valid", { field: "capacity" });
    }
    const data: Catalog = {
        supportPhone: String(body.supportPhone ?? "").trim(),
        deliveryDistancesKm: body.deliveryDistancesKm,
        capacity: body.capacity,
        foodTypes: body.foodTypes,
        cookingStyles: body.cookingStyles,
        meals: body.meals,
        dishes: body.dishes,
        specialities: body.specialities,
    };
    await CatalogModel.updateOne({ key: KEY }, { $set: { data } }, { upsert: true });
    await clearCache("catalog");
    return data;
};
