import mongoose, { Schema } from "mongoose";
import { DISH_TYPES, MEALS } from "./menu.model.js";

/** One dish in the admin-managed global menu that chefs can pick from. */
const dishSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        name: { type: String, required: true },
        type: { type: String, enum: DISH_TYPES, required: true },
        meals: { type: [String], enum: MEALS, default: [...MEALS] },
        description: { type: String, default: "" },
        active: { type: Boolean, default: true },
    },
    { timestamps: true },
);
dishSchema.index({ name: 1, type: 1 }, { unique: true });

const DishModel = mongoose.model("Dish", dishSchema);
export { dishSchema, DishModel };
