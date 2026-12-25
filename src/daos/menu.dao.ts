import { WeeklyMenuModel } from "../models/menu.schema.js";
import type { WeeklyMenu } from "../models/menu.model.js";

export const getWeeklyMenu = async (kitchenId: number, weekStart: string) => {
    return WeeklyMenuModel.findOne({ kitchenId, weekStart }).lean<WeeklyMenu>();
}

export const saveWeeklyMenu = async (menu: WeeklyMenu) => {
    return WeeklyMenuModel.findOneAndUpdate(
        { kitchenId: menu.kitchenId, weekStart: menu.weekStart },
        { $set: menu },
        { new: true, upsert: true, runValidators: true },
    ).lean<WeeklyMenu>();
}

export const deleteMenusOfKitchen = async (kitchenId: number) => {
    return WeeklyMenuModel.deleteMany({ kitchenId });
}
