import mongoose, { Schema } from "mongoose";
import { MENU_STATUSES } from "./menu.model.js";

const mealSchema = new Schema(
    {
        veg: { type: [String], default: [] },
        nonVeg: { type: [String], default: [] },
    },
    { _id: false },
);

const daySchema = new Schema(
    {
        lunch: { type: mealSchema, default: () => ({}) },
        dinner: { type: mealSchema, default: () => ({}) },
    },
    { _id: false },
);

const weeklyMenuSchema = new Schema(
    {
        kitchenId: { type: Number, required: true },
        weekStart: { type: String, required: true },
        days: { type: [daySchema], required: true },
        status: { type: String, enum: MENU_STATUSES, default: "draft" },
        hasUnpublishedChanges: { type: Boolean, default: false },
        publishedAt: { type: Date },
    },
    { timestamps: true },
);

weeklyMenuSchema.index({ kitchenId: 1, weekStart: 1 }, { unique: true });

const WeeklyMenuModel = mongoose.model("WeeklyMenu", weeklyMenuSchema);
export { weeklyMenuSchema, WeeklyMenuModel };
