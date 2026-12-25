import mongoose, { Schema } from "mongoose";
import { ITEM_DIETS, SECTION_MODES } from "./masterMenu.model.js";

const localizedSchema = new Schema(
    {
        en: { type: String, required: true },
        hi: { type: String, default: "" },
        mr: { type: String, default: "" },
    },
    { _id: false },
);

const sectionSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        name: { type: localizedSchema, required: true },
        mode: { type: String, enum: SECTION_MODES, default: "choose" },
        addon: { type: Boolean, default: false },
        position: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
    },
    { timestamps: true },
);

const itemSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        sectionId: { type: Number, required: true, index: true },
        name: { type: localizedSchema, required: true },
        diet: { type: String, enum: ITEM_DIETS, default: "both" },
        position: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
    },
    { timestamps: true },
);

const packageSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        name: { type: localizedSchema, required: true },
        picks: { type: Schema.Types.Mixed, default: {} },
        position: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
    },
    { timestamps: true, minimize: false },
);

const MenuSectionModel = mongoose.model("MenuSection", sectionSchema);
const MenuItemModel = mongoose.model("MenuItem", itemSchema);
const MealPackageModel = mongoose.model("MealPackage", packageSchema);
export { MenuSectionModel, MenuItemModel, MealPackageModel };
