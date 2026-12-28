import mongoose, { Schema } from "mongoose";
import { DISH_TYPES, MEALS } from "./menu.model.js";
import { ORDER_STATUSES } from "./order.model.js";

const tiffinOrderSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        kitchenId: { type: Number, required: true },
        customerId: { type: Number },
        planKey: { type: String },
        packageName: { type: String },
        extras: { type: [{ name: String, count: Number, price: Number, _id: false }], default: undefined },
        customerName: { type: String, required: true },
        customerMobile: { type: String },
        address: { type: String, required: true },
        date: { type: String, required: true },
        meal: { type: String, enum: MEALS, required: true },
        foodType: { type: String, enum: DISH_TYPES, required: true },
        price: { type: Number, required: true },
        status: { type: String, enum: ORDER_STATUSES, default: "scheduled" },
        deliveredAt: { type: Date },
    },
    { timestamps: true },
);

tiffinOrderSchema.index({ kitchenId: 1, date: 1, meal: 1 });
tiffinOrderSchema.index({ customerId: 1, date: -1 });

const TiffinOrderModel = mongoose.model("TiffinOrder", tiffinOrderSchema);
export { tiffinOrderSchema, TiffinOrderModel };
