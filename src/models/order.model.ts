import type { DishType, Meal } from "./menu.model.js";

// "scheduled" is a new order waiting for the chef. Then: preparing, out for delivery, delivered.
// The chef can reject a new order; the customer can cancel one that is still new.
export const ORDER_STATUSES = ["scheduled", "preparing", "out", "delivered", "skipped", "cancelled", "rejected"] as const;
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
    /** Shown only to the kitchen that must deliver the order. */
    customerMobile?: string;
    address: string;
    date: string;
    meal: Meal;
    foodType: DishType;
    price: number;
    status: OrderStatus;
    deliveredAt?: Date;
}
