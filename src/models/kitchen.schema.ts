import mongoose, { Schema } from "mongoose";
import { DOCUMENT_SLOTS, KITCHEN_FOOD_TYPES, KITCHEN_MEALS, KITCHEN_STATUSES } from "./kitchen.model.js";

const locationSchema = new Schema(
    {
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true },
        address: { type: String },
    },
    { _id: false },
);

const documentsSchema = new Schema(
    Object.fromEntries(DOCUMENT_SLOTS.map((slot) => [slot, { type: String }])),
    { _id: false },
);

const profileSchema = new Schema(
    {
        kitchenName: { type: String, required: true },
        description: { type: String },
        foodTypes: { type: [String], default: [] },
        cookingStyles: { type: [String], default: [] },
        mealsServed: { type: [String], default: [] },
        lunchCapacity: { type: Number, default: 0 },
        dinnerCapacity: { type: Number, default: 0 },
        pricing: { type: Schema.Types.Mixed, default: {} },
    },
    { _id: false },
);

const paymentSchema = new Schema(
    {
        pan: { type: String, required: true },
        accountHolder: { type: String, required: true },
        accountNumber: { type: String, required: true },
        ifsc: { type: String, required: true },
    },
    { _id: false },
);

const pauseSchema = new Schema(
    {
        mode: { type: String, enum: ["meal", "emergency"], required: true },
        meal: { type: String, enum: ["lunch", "dinner"] },
        date: { type: String, required: true },
    },
    { _id: false },
);

const mealPlanSchema = new Schema(
    {
        id: { type: String, required: true },
        name: { type: String, required: true },
        meals: { type: [String], enum: ["lunch", "dinner"], default: [] },
        active: { type: Boolean, default: true },
        vegPrice: { type: Number, default: 0 },
        nonVegPrice: { type: Number },
        details: { type: [String], default: [] },
    },
    { _id: false },
);

const kitchenSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        ownerId: { type: Number, required: true, unique: true },
        ownerName: { type: String, required: true },
        mobile: { type: String, required: true },
        location: { type: locationSchema },
        fssaiNumber: { type: String },
        certificatePhoto: { type: String },
        foodType: { type: String, enum: KITCHEN_FOOD_TYPES, default: "veg" },
        meals: { type: String, enum: KITCHEN_MEALS, default: "both" },
        maxTiffinsPerMeal: { type: Number, default: 0 },
        deliveryRadiusKm: { type: Number, default: 0 },
        deliveryTime: { type: String, default: "" },
        vegPrice: { type: Number, default: 0 },
        nonVegPrice: { type: Number },
        upiId: { type: String },
        status: { type: String, enum: KITCHEN_STATUSES, default: "draft" },
        leaveDates: { type: [String], default: [] },
        firstName: { type: String },
        surname: { type: String },
        hasFssai: { type: Boolean },
        documents: { type: documentsSchema },
        profile: { type: profileSchema },
        speciality: { type: [String], default: [] },
        payment: { type: paymentSchema },
        menuPublished: { type: Boolean, default: false },
        submittedAt: { type: Date },
        rating: { type: Number, default: 0 },
        reviewCount: { type: Number, default: 0 },
        pause: { type: pauseSchema },
        mealPlans: { type: [mealPlanSchema], default: [] },
    },
    { timestamps: true },
);

kitchenSchema.index({ status: 1 });

const KitchenModel = mongoose.model("Kitchen", kitchenSchema);
export { kitchenSchema, KitchenModel };
