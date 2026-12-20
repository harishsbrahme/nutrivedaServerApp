import { KitchenModel } from "../models/kitchen.schema.js";
import { TiffinOrderModel } from "../models/order.schema.js";
import { UserModel } from "../models/user.schema.js";
import { CUSTOMER_ROLE, KITCHEN_STATUSES } from "../models/kitchen.model.js";
import { todayKey } from "../utils/date.js";

/** Numbers for the web dashboard. */
export const getSummary = async () => {
    const counts = await Promise.all(KITCHEN_STATUSES.map((status) => KitchenModel.countDocuments({ status })));
    const [customers, ordersToday, ordersTotal] = await Promise.all([
        UserModel.countDocuments({ role: CUSTOMER_ROLE }),
        TiffinOrderModel.countDocuments({ date: todayKey(), status: { $ne: "cancelled" } }),
        TiffinOrderModel.countDocuments({ status: { $ne: "cancelled" } }),
    ]);
    return {
        kitchens: Object.fromEntries(KITCHEN_STATUSES.map((status, index) => [status, counts[index]])),
        customers,
        ordersToday,
        ordersTotal,
    };
};
