import type { DishType, Meal } from "./menu.model.js";

export const ORDER_STATUSES = ["scheduled", "delivered", "skipped", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** One tiffin a kitchen must cook and deliver on a given date and meal. */
export interface TiffinOrder {
    id: number;
    kitchenId: number;
    customerId?: number;
    customerName: string;
    address: string;
    date: string;
    meal: Meal;
    foodType: DishType;
    price: number;
    status: OrderStatus;
    deliveredAt?: Date;
}
