import { KitchenModel } from "../models/kitchen.schema.js";
import { TiffinOrderModel } from "../models/order.schema.js";
import { UserModel } from "../models/user.schema.js";
import { CUSTOMER_ROLE, KITCHEN_STATUSES } from "../models/kitchen.model.js";
import { DishModel } from "../models/dish.schema.js";
import { LottieModel } from "../models/lottie.schema.js";
import { DISH_TYPES, MEALS, type Meal } from "../models/menu.model.js";
import { ORDER_STATUSES, type OrderStatus } from "../models/order.model.js";
import { isDateKey, todayKey } from "../utils/date.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { cached, clearCache } from "./cache.service.js";
import { asBody, optionalString, parseId, requireOneOf, requireString, requireStringArray } from "../utils/validators.js";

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

const ORDER_LIMIT = 5000;

/** Every tiffin order with the kitchen's name, newest first. All filters are optional. */
export const listOrders = async (query: Record<string, unknown>) => {
    const filter: Record<string, unknown> = {};
    const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    const from = text(query.from);
    const to = text(query.to);
    if (from || to) {
        if ((from && !isDateKey(from)) || (to && !isDateKey(to))) {
            throw badRequest("Dates must look like 2026-12-31");
        }
        filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    }
    const status = text(query.status);
    if (status) {
        if (!ORDER_STATUSES.includes(status as OrderStatus)) throw badRequest("Invalid order status");
        filter.status = status;
    }
    const kitchenId = text(query.kitchenId);
    if (kitchenId) filter.kitchenId = parseId(kitchenId);

    const [orders, kitchens] = await Promise.all([
        TiffinOrderModel.find(filter).sort({ date: -1, id: -1 }).limit(ORDER_LIMIT).lean(),
        KitchenModel.find({}, { id: 1, ownerName: 1, "profile.kitchenName": 1 }).lean(),
    ]);
    const names = new Map(kitchens.map((k) => [k.id, k.profile?.kitchenName || k.ownerName]));
    return orders.map(({ _id, __v, ...order }) => ({ ...order, kitchenName: names.get(order.kitchenId) ?? `Kitchen ${order.kitchenId}` }));
};

// "User" is the role of customers who signed up before the GharSe apps
const CUSTOMER_ROLES = ["Customer", "User"];

/** Customers only (chefs are in Kitchens, admins in Admin access), with how many orders each placed. */
export const listUsers = async () => {
    const [users, counts] = await Promise.all([
        UserModel.find({ role: { $in: CUSTOMER_ROLES } }, { _id: 0, id: 1, name: 1, email: 1, mobile: 1, role: 1 }).sort({ id: 1 }).lean(),
        TiffinOrderModel.aggregate<{ _id: number; count: number }>([
            { $match: { customerId: { $ne: null } } },
            { $group: { _id: "$customerId", count: { $sum: 1 } } },
        ]),
    ]);
    const orders = new Map(counts.map((c) => [c._id, c.count]));
    return users.map((user) => ({ ...user, orders: orders.get(user.id) ?? 0 }));
};

export const deleteUser = async (id: number) => {
    const user = await UserModel.findOne({ id }).lean();
    if (!user) throw notFound("User not found");
    if (!CUSTOMER_ROLES.includes(user.role)) {
        throw badRequest("Only customers can be deleted here. Delete a chef from Kitchens, or remove an admin in Admin access.");
    }
    await TiffinOrderModel.updateMany({ customerId: id, status: "scheduled" }, { $set: { status: "cancelled" } });
    await UserModel.deleteOne({ id });
};

export const listDishes = () => DishModel.find({}, { _id: 0, __v: 0 }).sort({ type: 1, name: 1 }).lean();

const dishFields = (input: unknown) => {
    const body = asBody(input);
    const meals = [...new Set(requireStringArray(body, "meals"))].filter((meal): meal is Meal => (MEALS as readonly string[]).includes(meal));
    if (meals.length === 0) throw badRequest("Pick lunch, dinner or both", { field: "meals" });
    return {
        name: requireString(body, "name", 2),
        type: requireOneOf(body, "type", DISH_TYPES),
        meals,
        description: optionalString(body, "description") ?? "",
        active: body.active !== false,
    };
};

export const createDish = async (input: unknown) => {
    const fields = dishFields(input);
    if (await DishModel.exists({ name: new RegExp(`^${fields.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), type: fields.type })) {
        throw conflict("This dish is already in the menu");
    }
    const last = await DishModel.findOne().sort({ id: -1 }).select({ id: 1 }).lean();
    const dish = await DishModel.create({ id: (last?.id ?? 0) + 1, ...fields });
    const { _id, __v, ...plain } = dish.toObject();
    return plain;
};

export const updateDish = async (id: number, input: unknown) => {
    const dish = await DishModel.findOneAndUpdate({ id }, dishFields(input), { new: true, projection: { _id: 0, __v: 0 } }).lean();
    if (!dish) throw notFound("Dish not found");
    return dish;
};

export const deleteDish = async (id: number) => {
    if (!(await DishModel.findOneAndDelete({ id }))) throw notFound("Dish not found");
};

const lottieFields = (input: unknown) => {
    const body = asBody(input);
    const url = requireString(body, "url");
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        throw badRequest("Enter a full link such as https://.../animation.json", { field: "url" });
    }
    if (parsed.protocol !== "https:") {
        throw badRequest("The animation link must start with https://", { field: "url" });
    }
    return {
        title: requireString(body, "title", 2),
        url: parsed.toString(),
        position: Number.isFinite(Number(body.position)) ? Number(body.position) : 0,
        active: body.active !== false,
    };
};

const lottieProjection = { _id: 0, __v: 0, createdAt: 0, updatedAt: 0 };

export const listLotties = () => LottieModel.find({}, lottieProjection).sort({ position: 1, id: 1 }).lean();

/** What the customer app loads: active animations only. An empty list means the app hides the section. */
export const listActiveLotties = () =>
    cached("lotties", 300, () => LottieModel.find({ active: true }, { ...lottieProjection, active: 0 }).sort({ position: 1, id: 1 }).lean());

export const createLottie = async (input: unknown) => {
    const last = await LottieModel.findOne().sort({ id: -1 }).select({ id: 1 }).lean();
    const lottie = await LottieModel.create({ id: (last?.id ?? 0) + 1, ...lottieFields(input) });
    await clearCache("lotties");
    const { _id, __v, createdAt, updatedAt, ...plain } = lottie.toObject();
    return plain;
};

export const updateLottie = async (id: number, input: unknown) => {
    const lottie = await LottieModel.findOneAndUpdate({ id }, lottieFields(input), { new: true, projection: lottieProjection }).lean();
    if (!lottie) throw notFound("Animation not found");
    await clearCache("lotties");
    return lottie;
};

export const deleteLottie = async (id: number) => {
    if (!(await LottieModel.findOneAndDelete({ id }))) throw notFound("Animation not found");
    await clearCache("lotties");
};
