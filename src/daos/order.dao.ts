import { TiffinOrderModel } from "../models/order.schema.js";
import type { OrderStatus, TiffinOrder } from "../models/order.model.js";
import type { Meal } from "../models/menu.model.js";

export const getOrdersForDay = async (kitchenId: number, date: string, meal?: Meal) => {
    const filter = meal ? { kitchenId, date, meal } : { kitchenId, date };
    return TiffinOrderModel.find(filter).sort({ meal: 1, id: 1 }).lean<TiffinOrder[]>();
}

export const getOrdersInRange = async (kitchenId: number, fromDate: string, toDate: string) => {
    return TiffinOrderModel.find({ kitchenId, date: { $gte: fromDate, $lte: toDate } })
        .sort({ date: -1 })
        .lean<TiffinOrder[]>();
}

export const getOrderById = async (id: number) => {
    return TiffinOrderModel.findOne({ id }).lean<TiffinOrder>();
}

export const updateOrderStatus = async (id: number, status: OrderStatus, deliveredAt?: Date) => {
    const update = deliveredAt ? { $set: { status, deliveredAt } } : { $set: { status }, $unset: { deliveredAt: 1 } };
    return TiffinOrderModel.findOneAndUpdate({ id }, update, { new: true }).lean<TiffinOrder>();
}

export const skipOrdersForDay = async (kitchenId: number, date: string) => {
    return TiffinOrderModel.updateMany({ kitchenId, date, status: "scheduled" }, { $set: { status: "skipped" } });
}

export const restoreSkippedOrdersForDay = async (kitchenId: number, date: string) => {
    return TiffinOrderModel.updateMany({ kitchenId, date, status: "skipped" }, { $set: { status: "scheduled" } });
}

export const getMaxOrderId = async (): Promise<number> => {
    const lastOrder = await TiffinOrderModel.findOne().sort({ id: -1 }).select({ id: 1 }).lean();
    return lastOrder?.id ?? 0;
}

export const createOrders = async (orders: TiffinOrder[]) => {
    return TiffinOrderModel.insertMany(orders);
}

export const cancelScheduledOrdersOfKitchen = async (kitchenId: number) => {
    return TiffinOrderModel.updateMany({ kitchenId, status: "scheduled" }, { $set: { status: "cancelled" } });
}
