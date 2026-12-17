import mongoose, { Schema } from "mongoose";
import { KITCHEN_FOOD_TYPES, KITCHEN_MEALS, KITCHEN_STATUSES } from "./kitchen.model.js";

const locationSchema = new Schema(
    {
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true },
        address: { type: String },
    },
    { _id: false },
);

const kitchenSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        ownerId: { type: Number, required: true, unique: true },
        ownerName: { type: String, required: true },
        mobile: { type: String, required: true },
        location: { type: locationSchema, required: true },
        fssaiNumber: { type: String, required: true },
        certificatePhoto: { type: String },
        foodType: { type: String, enum: KITCHEN_FOOD_TYPES, required: true },
        meals: { type: String, enum: KITCHEN_MEALS, required: true },
        maxTiffinsPerMeal: { type: Number, required: true },
        deliveryRadiusKm: { type: Number, required: true },
        deliveryTime: { type: String, required: true },
        vegPrice: { type: Number, required: true },
        nonVegPrice: { type: Number },
        upiId: { type: String, required: true },
        status: { type: String, enum: KITCHEN_STATUSES, default: "pending" },
        leaveDates: { type: [String], default: [] },
    },
    { timestamps: true },
);

kitchenSchema.index({ status: 1 });

const KitchenModel = mongoose.model("Kitchen", kitchenSchema);
export { kitchenSchema, KitchenModel };
