import { getAllKitchens, getKitchenById } from "../daos/kitchen.dao.js";
import { getWeeklyMenu } from "../daos/menu.dao.js";
import { createOrders, getMaxOrderId, getOrderById, updateOrderStatus } from "../daos/order.dao.js";
import { TiffinOrderModel } from "../models/order.schema.js";
import { CustomerModel } from "../models/user.schema.js";
import { KitchenModel } from "../models/kitchen.schema.js";
import { CUSTOMER_ROLE, type Kitchen, type KitchenLocation } from "../models/kitchen.model.js";
import { DISH_TYPES, MEALS, emptyDay } from "../models/menu.model.js";
import type { OrderExtra, TiffinOrder } from "../models/order.model.js";
import { addDays, fromDateKey, getWeekStart, isDateKey, todayKey } from "../utils/date.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { asBody, requireNumber, requireOneOf, requireString } from "../utils/validators.js";
import { cached } from "./cache.service.js";
import { getMasterMenu } from "./masterMenu.service.js";
import { toPublicPlans } from "./menuPlan.service.js";

const distanceKm = (from: KitchenLocation, latitude: number, longitude: number) => {
    const rad = (degrees: number) => (degrees * Math.PI) / 180;
    const a =
        Math.sin(rad(latitude - from.latitude) / 2) ** 2 +
        Math.cos(rad(from.latitude)) * Math.cos(rad(latitude)) * Math.sin(rad(longitude - from.longitude) / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(a)) * 10) / 10;
};

/** What a customer may see. Never add identity, bank, phone or exact address fields here. */
const toListing = (kitchen: Kitchen, distance?: number) => ({
    id: kitchen.id,
    name: kitchen.profile?.kitchenName || `${kitchen.firstName ?? kitchen.ownerName}'s kitchen`,
    chefName: kitchen.firstName ?? kitchen.ownerName,
    description: kitchen.profile?.description ?? "",
    photos: [kitchen.documents?.photo0, kitchen.documents?.photo1, kitchen.documents?.photo2].filter(Boolean),
    foodTypes: kitchen.profile?.foodTypes ?? (kitchen.foodType === "both" ? ["veg", "nonVeg"] : ["veg"]),
    cookingStyles: kitchen.profile?.cookingStyles ?? [],
    speciality: kitchen.speciality ?? [],
    vegPrice: kitchen.vegPrice,
    nonVegPrice: kitchen.nonVegPrice ?? null,
    deliveryRadiusKm: kitchen.deliveryRadiusKm,
    meals: kitchen.meals,
    distanceKm: distance ?? null,
});

/** Approved kitchens. With a position, only those that deliver there, nearest first. */
export const listKitchens = async (query: Record<string, unknown>) => {
    const latitude = Number(query.lat);
    const longitude = Number(query.lng);
    const located = query.lat !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude);
    const kitchens = await cached("kitchen:approved", 60, () => getAllKitchens("approved"));
    return kitchens
        .map((kitchen) => ({
            kitchen,
            distance: located && kitchen.location ? distanceKm(kitchen.location, latitude, longitude) : undefined,
        }))
        .filter(({ kitchen, distance }) => !located || (distance !== undefined && distance <= kitchen.deliveryRadiusKm))
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
        .map(({ kitchen, distance }) => toListing(kitchen, distance));
};

const getApprovedKitchen = async (id: number) => {
    const kitchen = await getKitchenById(id);
    if (!kitchen || kitchen.status !== "approved") {
        throw notFound("Kitchen Not Found");
    }
    return kitchen;
};

/** Published dishes for today and the following 6 days. */
const getUpcomingDays = async (kitchen: Kitchen) => {
    const today = todayKey();
    const weekStart = getWeekStart(today);
    const menus = await Promise.all([weekStart, addDays(weekStart, 7)].map((start) => getWeeklyMenu(kitchen.id, start)));

    return Array.from({ length: 7 }, (_, offset) => {
        const date = addDays(today, offset);
        const menu = menus[getWeekStart(date) === weekStart ? 0 : 1];
        const day = menu?.status === "published" ? menu.days[(fromDateKey(date).getDay() + 6) % 7] : undefined;
        const meals = day ?? emptyDay();
        return { date, onLeave: kitchen.leaveDates.includes(date), lunch: meals.lunch, dinner: meals.dinner };
    });
};

export const getKitchenDetail = (id: number) =>
    cached(`kitchen:${id}`, 60, async () => {
        const kitchen = await getApprovedKitchen(id);
        const master = await getMasterMenu(true);
        return { ...toListing(kitchen), days: await getUpcomingDays(kitchen), plans: toPublicPlans(kitchen, master) };
    });

/** The price of one tiffin from a menu plan, with any extras the customer ticked. */
const priceFromPlan = async (kitchen: Kitchen, body: Record<string, unknown>, meal: string, foodType: string) => {
    const planKey = requireString(body, "planKey");
    const plan = kitchen.menuPlans?.find((entry) => entry.key === planKey);
    if (!plan || plan.shift !== meal || plan.diet !== foodType) {
        throw badRequest("Pick a menu this kitchen serves", { field: "planKey" });
    }
    const master = await getMasterMenu(true);
    const published = toPublicPlans(kitchen, master).find((entry) => entry.key === planKey);
    if (!published) throw badRequest("This menu is not available any more", { field: "planKey" });

    const wanted = Array.isArray(body.extras) ? body.extras : [];
    const extras: OrderExtra[] = [];
    for (const entry of wanted) {
        const row = asBody(entry);
        const count = Number(row.count);
        const addon = published.addons.find((candidate) => candidate.ref === row.ref);
        if (!addon || !Number.isInteger(count) || count < 1 || count > 10) {
            throw badRequest("An extra is not available", { field: "extras" });
        }
        if (extras.some((extra) => extra.name === addon.name.en)) continue;
        extras.push({ name: addon.qty > 1 ? `${addon.qty} × ${addon.name.en}` : addon.name.en, count, price: addon.price });
    }
    const extraTotal = extras.reduce((sum, extra) => sum + extra.price * extra.count, 0);
    return { planKey, packageName: published.package.name.en, extras, price: plan.price + extraTotal };
};

export const placeOrder = async (customerId: number, input: unknown) => {
    const body = asBody(input);
    const kitchen = await getApprovedKitchen(requireNumber(body, "kitchenId", 1));
    const date = body.date;
    if (!isDateKey(date) || date < todayKey() || date > addDays(todayKey(), 6)) {
        throw badRequest("Pick a date in the next 7 days", { field: "date" });
    }
    // The app sends where the customer is. A kitchen only delivers inside its own distance
    const [latitude, longitude] = [Number(body.latitude), Number(body.longitude)];
    if (body.latitude !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude) && kitchen.location) {
        if (distanceKm(kitchen.location, latitude, longitude) > kitchen.deliveryRadiusKm) {
            throw badRequest(`This kitchen delivers only within ${kitchen.deliveryRadiusKm} km`, { field: "address" });
        }
    }
    const meal = requireOneOf(body, "meal", MEALS);
    const foodType = requireOneOf(body, "foodType", DISH_TYPES);
    const address = requireString(body, "address", 5);
    const quantity = body.quantity === undefined ? 1 : requireNumber(body, "quantity", 1);
    if (!Number.isInteger(quantity) || quantity > 10) {
        throw badRequest("Quantity must be between 1 and 10", { field: "quantity" });
    }

    const day = (await getUpcomingDays(kitchen)).find((item) => item.date === date)!;
    // Kitchens that built menu plans sell those; older kitchens still sell their weekly menu.
    const usesPlans = (kitchen.menuPlans?.length ?? 0) > 0;
    const planned = usesPlans ? await priceFromPlan(kitchen, body, meal, foodType) : undefined;
    if (day.onLeave || (!planned && day[meal][foodType].length === 0)) {
        throw badRequest("This meal is not available on that day", { field: "date" });
    }
    const booked = await TiffinOrderModel.countDocuments({
        kitchenId: kitchen.id,
        date,
        meal,
        status: { $in: ["scheduled", "preparing", "out", "delivered"] },
    });
    const capacity =
        (meal === "lunch" ? kitchen.profile?.lunchCapacity : kitchen.profile?.dinnerCapacity) || kitchen.maxTiffinsPerMeal;
    if (booked + quantity > capacity) {
        throw conflict("This meal is fully booked");
    }

    const customer = await CustomerModel.findOne({ id: customerId }).lean<{ name: string; mobile?: string }>();
    const price = planned?.price ?? (foodType === "nonVeg" ? (kitchen.nonVegPrice ?? kitchen.vegPrice) : kitchen.vegPrice);
    const firstId = (await getMaxOrderId()) + 1;
    const orders: TiffinOrder[] = Array.from({ length: quantity }, (_, index) => ({
        id: firstId + index,
        kitchenId: kitchen.id,
        customerId,
        customerName: customer!.name,
        ...(customer!.mobile ? { customerMobile: customer!.mobile } : {}),
        address,
        date,
        meal,
        foodType,
        price,
        ...(planned ? { planKey: planned.planKey, packageName: planned.packageName, extras: planned.extras } : {}),
        status: "scheduled",
    }));
    await createOrders(orders);
    return orders;
};

export const getMyOrders = async (customerId: number) => {
    const orders = await TiffinOrderModel.find({ customerId }).sort({ date: -1, id: -1 }).limit(100).lean<TiffinOrder[]>();
    const kitchens = await KitchenModel.find({ id: { $in: orders.map((order) => order.kitchenId) } }).lean<Kitchen[]>();
    const names = new Map(kitchens.map((kitchen) => [kitchen.id, toListing(kitchen).name]));
    return orders.map(({ id, kitchenId, date, meal, foodType, price, status, address, packageName, extras }) => ({
        id,
        kitchenId,
        kitchenName: names.get(kitchenId) ?? "",
        date,
        meal,
        foodType,
        price,
        status,
        address,
        packageName: packageName ?? null,
        extras: extras ?? [],
    }));
};

export const cancelOrder = async (customerId: number, orderId: number) => {
    const order = await getOrderById(orderId);
    if (!order || order.customerId !== customerId) {
        throw notFound("Order Not Found");
    }
    if (order.status !== "scheduled" || order.date <= todayKey()) {
        throw badRequest("Only tiffins from tomorrow onwards can be cancelled");
    }
    await updateOrderStatus(orderId, "cancelled");
    return getMyOrders(customerId);
};
