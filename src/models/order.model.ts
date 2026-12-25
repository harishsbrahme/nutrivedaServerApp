import type { DishType, Meal } from "./menu.model.js";

export const ORDER_STATUSES = ["scheduled", "delivered", "skipped", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderExtra {
    name: string;
    count: number;
    price: number;
}

/** One tiffin a kitchen must cook and deliver on a given date and meal. */
export interface TiffinOrder {
    id: number;
    kitchenId: number;
    customerId?: number;
    /** Set when the order was placed from a menu plan. `price` already includes the extras. */
    planKey?: string;
    packageName?: string;
    extras?: OrderExtra[];
    customerName: string;
    address: string;
    date: string;
    meal: Meal;
    foodType: DishType;
    price: number;
    status: OrderStatus;
    deliveredAt?: Date;
}
