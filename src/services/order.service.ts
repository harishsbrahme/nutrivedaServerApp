import {
    getOrderById as GetOrderById,
    getOrdersForDay as GetOrdersForDay,
    updateOrderStatus as UpdateOrderStatus,
} from "../daos/order.dao.js";
import type { Kitchen } from "../models/kitchen.model.js";
import { MEALS, type Meal } from "../models/menu.model.js";
import { addDays, isDateKey, todayKey } from "../utils/date.js";
import { badRequest, notFound } from "../utils/http-error.js";
import { asBody } from "../utils/validators.js";

/** Today's tiffins for the kitchen, with the counts shown on the Today screen. */
export const getDaySummary = async (kitchen: Kitchen, dateInput: unknown, mealInput: unknown) => {
    const date = dateInput === undefined ? todayKey() : dateInput;
    if (!isDateKey(date)) {
        throw badRequest("date must be YYYY-MM-DD", { field: "date" });
    }
    if (mealInput !== undefined && !MEALS.includes(mealInput as Meal)) {
        throw badRequest("meal must be lunch or dinner", { field: "meal" });
    }
    const meal = mealInput as Meal | undefined;
    const orders = (await GetOrdersForDay(kitchen.id, date, meal)).filter((order) => order.status !== "cancelled");
    const active = orders.filter((order) => order.status !== "skipped");

    return {
        date,
        meal: meal ?? null,
        counts: {
            toCook: active.length,
            delivered: orders.filter((order) => order.status === "delivered").length,
            skipped: orders.length - active.length,
            veg: active.filter((order) => order.foodType === "veg").length,
            nonVeg: active.filter((order) => order.foodType === "nonVeg").length,
        },
        orders,
        onLeaveToday: kitchen.leaveDates.includes(date),
        onLeaveTomorrow: kitchen.leaveDates.includes(addDays(date, 1)),
    };
}

export const setDelivered = async (kitchen: Kitchen, orderId: number, input: unknown) => {
    const delivered = asBody(input).delivered;
    if (typeof delivered !== "boolean") {
        throw badRequest("delivered must be true or false", { field: "delivered" });
    }
    const order = await GetOrderById(orderId);
    if (!order || order.kitchenId !== kitchen.id) {
        throw notFound("Order Not Found");
    }
    if (order.status === "skipped" || order.status === "cancelled") {
        throw badRequest(`A ${order.status} tiffin cannot be delivered`);
    }
    return UpdateOrderStatus(orderId, delivered ? "delivered" : "scheduled", delivered ? new Date() : undefined);
}
