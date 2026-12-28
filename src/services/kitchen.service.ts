import bcrypt from "bcrypt";
import {
    createUser as CreateUser,
    deleteUserById as DeleteUserById,
    getMaxUserId as GetMaxUserId,
    getUserByEmail as GetUserByEmail,
} from "../daos/user.dao.js";
import {
    createKitchen as CreateKitchen,
    deleteKitchen as DeleteKitchen,
    getAllKitchens as GetAllKitchens,
    getKitchenById as GetKitchenById,
    getKitchenByOwnerId as GetKitchenByOwnerId,
    getMaxKitchenId as GetMaxKitchenId,
    clearKitchenPause as ClearKitchenPause,
    updateKitchen as UpdateKitchen,
} from "../daos/kitchen.dao.js";
import { deleteMenusOfKitchen as DeleteMenusOfKitchen } from "../daos/menu.dao.js";
import {
    cancelScheduledOrdersOfKitchen as CancelScheduledOrdersOfKitchen,
    restoreSkippedOrdersForDay as RestoreSkippedOrdersForDay,
    skipOrdersForDay as SkipOrdersForDay,
} from "../daos/order.dao.js";
import {
    CHEF_ROLE,
    KITCHEN_FOOD_TYPES,
    KITCHEN_MEALS,
    KITCHEN_STATUSES,
    REVIEW_SECTIONS,
    type ReviewIssue,
    type Kitchen,
    type KitchenPause,
    type KitchenStatus,
    type MealPlan,
} from "../models/kitchen.model.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { generateAuthTokens } from "../utils/token.js";
import { ChefModel } from "../models/user.schema.js";
import { clearCache } from "./cache.service.js";
import { assertMobileFree } from "./mobile.service.js";
import { isDateKey, todayKey } from "../utils/date.js";
import {
    asBody,
    EMAIL_PATTERN,
    FSSAI_PATTERN,
    MOBILE_PATTERN,
    optionalString,
    requireNumber,
    requireOneOf,
    requireString,
    requireStringArray,
    UPI_PATTERN,
} from "../utils/validators.js";

type KitchenDetails = Omit<Kitchen, "id" | "ownerId" | "ownerName" | "status" | "leaveDates" | "certificatePhoto">;

const parseKitchenDetails = (input: unknown): KitchenDetails => {
    const body = asBody(input);
    const mobile = requireString(body, "mobile");
    if (!MOBILE_PATTERN.test(mobile)) {
        throw badRequest("Mobile number must be 10 digits", { field: "mobile" });
    }
    const fssaiNumber = requireString(body, "fssaiNumber");
    if (!FSSAI_PATTERN.test(fssaiNumber)) {
        throw badRequest("FSSAI number must be 14 digits", { field: "fssaiNumber" });
    }
    const upiId = requireString(body, "upiId");
    if (!UPI_PATTERN.test(upiId)) {
        throw badRequest("UPI ID is not valid", { field: "upiId" });
    }
    const location = asBody(body.location);
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    if (Number.isNaN(latitude) || Number.isNaN(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        throw badRequest("Kitchen location is required", { field: "location" });
    }
    const address = optionalString(location, "address");
    const foodType = requireOneOf(body, "foodType", KITCHEN_FOOD_TYPES);
    const details: KitchenDetails = {
        mobile,
        location: address ? { latitude, longitude, address } : { latitude, longitude },
        fssaiNumber,
        foodType,
        meals: requireOneOf(body, "meals", KITCHEN_MEALS),
        maxTiffinsPerMeal: requireNumber(body, "maxTiffinsPerMeal", 1),
        deliveryRadiusKm: requireNumber(body, "deliveryRadiusKm", 0.5),
        deliveryTime: requireString(body, "deliveryTime"),
        vegPrice: requireNumber(body, "vegPrice", 1),
        upiId,
    };
    if (foodType === "both") {
        details.nonVegPrice = requireNumber(body, "nonVegPrice", 1);
    }
    return details;
};

const toPublicUser = (user: { id: number; name: string; email?: string | null; role: string }) => ({
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    role: user.role,
});

/** Creates a Chef user and their kitchen (pending approval), then signs them in. */
export const registerKitchen = async (input: unknown) => {
    const body = asBody(input);
    const owner = asBody(body.owner);
    const name = requireString(owner, "name", 2);
    const email = requireString(owner, "email").toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
        throw badRequest("Email is not valid", { field: "email" });
    }
    const password = requireString(owner, "password", 8);
    const details = parseKitchenDetails(body.kitchen);

    if (await GetUserByEmail(email)) {
        throw conflict("Email is already registered");
    }
    await assertMobileFree(details.mobile);

    const userId = (await GetMaxUserId()) + 1;
    const user = await CreateUser({
        id: userId,
        name,
        email,
        password: await bcrypt.hash(password, 10),
        role: CHEF_ROLE,
    });

    try {
        const kitchen = await CreateKitchen({
            ...details,
            id: (await GetMaxKitchenId()) + 1,
            ownerId: userId,
            ownerName: name,
            status: "pending",
            leaveDates: [],
        });
        const publicUser = toPublicUser(user);
        return { user: publicUser, kitchen: kitchen.toObject(), ...generateAuthTokens(publicUser) };
    } catch (error) {
        await DeleteUserById(userId);
        throw error;
    }
}

export const getKitchenForOwner = async (ownerId: number): Promise<Kitchen> => {
    const kitchen = await GetKitchenByOwnerId(ownerId);
    if (!kitchen) {
        throw notFound("Kitchen Not Found");
    }
    return kitchen;
}

export const updateMyKitchen = async (ownerId: number, input: unknown) => {
    const kitchen = await getKitchenForOwner(ownerId);
    const details = parseKitchenDetails(input);
    await assertMobileFree(details.mobile, ownerId);
    return UpdateKitchen(kitchen.id, details);
}

export const saveCertificatePhoto = async (ownerId: number, filePath: string | undefined) => {
    if (!filePath) {
        throw badRequest("Certificate photo is required", { field: "certificate" });
    }
    const kitchen = await getKitchenForOwner(ownerId);
    return UpdateKitchen(kitchen.id, { certificatePhoto: filePath });
}

/** Marks or clears a leave day. Scheduled tiffins that day are skipped (or restored). */
export const setLeave = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const date = body.date;
    if (!isDateKey(date) || date < todayKey()) {
        throw badRequest("Leave date must be today or later", { field: "date" });
    }
    if (typeof body.onLeave !== "boolean") {
        throw badRequest("onLeave must be true or false", { field: "onLeave" });
    }
    const kitchen = await getKitchenForOwner(ownerId);
    const leaveDates = new Set(kitchen.leaveDates);
    if (body.onLeave) {
        leaveDates.add(date);
        await SkipOrdersForDay(kitchen.id, date);
    } else {
        leaveDates.delete(date);
        await RestoreSkippedOrdersForDay(kitchen.id, date);
    }
    return UpdateKitchen(kitchen.id, { leaveDates: [...leaveDates].sort() });
}

export const getAllKitchens = async (status: unknown) => {
    if (status !== undefined && !KITCHEN_STATUSES.includes(status as KitchenStatus)) {
        throw badRequest("Invalid kitchen status");
    }
    return GetAllKitchens(status as KitchenStatus | undefined);
}

/** The admin's decision. "changes" needs a list of what to fix; "rejected" may carry a reason. */
export const updateKitchenStatus = async (id: number, input: unknown) => {
    const body = asBody(input);
    const status = requireOneOf(body, "status", KITCHEN_STATUSES);
    if (!(await GetKitchenById(id))) {
        throw notFound("Kitchen Not Found");
    }
    const issues = Array.isArray(body.issues) ? body.issues : [];
    if (status === "changes" && (issues.length === 0 || issues.length > 10)) throw badRequest("Add 1 to 10 things to fix", { field: "issues" });
    const reviewIssues: ReviewIssue[] =
        status === "changes"
            ? issues.map((entry) => {
                  const row = asBody(entry);
                  return { title: requireString(row, "title", 2), message: requireString(row, "message", 2), section: requireOneOf(row, "section", REVIEW_SECTIONS) };
              })
            : [];
    const statusReason = status === "rejected" ? (optionalString(body, "reason") ?? "") : "";
    if (statusReason.length > 200) throw badRequest("The reason can be 200 letters", { field: "reason" });
    const kitchen = await UpdateKitchen(id, { status, reviewIssues, statusReason });
    await clearCache("kitchen");
    return kitchen;
}


/** Pauses one meal for today, turns the kitchen off, or turns it back on. */
export const setPause = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const mode = requireOneOf(body, "mode", ["none", "meal", "emergency"] as const);
    const kitchen = await getKitchenForOwner(ownerId);
    if (mode === "none") {
        return ClearKitchenPause(kitchen.id);
    }
    const pause: KitchenPause = { mode, date: todayKey() };
    if (mode === "meal") {
        pause.meal = requireOneOf(body, "meal", ["lunch", "dinner"] as const);
    }
    return UpdateKitchen(kitchen.id, { pause });
}

const parseMealPlan = (input: unknown, index: number): MealPlan => {
    const body = asBody(input);
    const meals = requireStringArray(body, "meals").filter((meal): meal is "lunch" | "dinner" => meal === "lunch" || meal === "dinner");
    if (meals.length === 0) {
        throw badRequest("Choose lunch, dinner or both", { field: `mealPlans.${index}.meals` });
    }
    const details = requireStringArray(body, "details").map((line) => line.trim()).filter(Boolean);
    if (details.length > 8 || details.some((line) => line.length > 120)) {
        throw badRequest("Details are too long", { field: `mealPlans.${index}.details` });
    }
    const nonVegPrice = body.nonVegPrice === undefined || body.nonVegPrice === null || body.nonVegPrice === "" ? undefined : requireNumber(body, "nonVegPrice", 0);
    return {
        id: requireString(body, "id"),
        name: requireString(body, "name", 2).slice(0, 40),
        meals,
        active: body.active !== false,
        vegPrice: requireNumber(body, "vegPrice", 0),
        ...(nonVegPrice !== undefined ? { nonVegPrice } : {}),
        details,
    };
}

/** Replaces the kitchen's whole list of meal plans. */
export const saveMealPlans = async (ownerId: number, input: unknown) => {
    const list = asBody(input).mealPlans;
    if (!Array.isArray(list) || list.length > 20) {
        throw badRequest("mealPlans must be a list of up to 20 plans", { field: "mealPlans" });
    }
    const mealPlans = list.map(parseMealPlan);
    if (new Set(mealPlans.map((plan) => plan.id)).size !== mealPlans.length) {
        throw badRequest("Meal plan ids must be unique", { field: "mealPlans" });
    }
    const kitchen = await getKitchenForOwner(ownerId);
    return UpdateKitchen(kitchen.id, { mealPlans });
}

/** Removes the kitchen, its menus and the chef's login. Upcoming orders are cancelled; past orders stay for the records. */
export const deleteKitchen = async (id: number) => {
    const kitchen = await GetKitchenById(id);
    if (!kitchen) {
        throw notFound("Kitchen Not Found");
    }
    await CancelScheduledOrdersOfKitchen(id);
    await DeleteMenusOfKitchen(id);
    await DeleteKitchen(id);
    await DeleteUserById(kitchen.ownerId);
    await clearCache("kitchen");
}

/** Admin sets the mobile number of a kitchen and of the chef's login. A number belongs to one account only. */
export const updateKitchenMobile = async (id: number, input: unknown) => {
    const mobile = requireString(asBody(input), "mobile");
    if (!MOBILE_PATTERN.test(mobile)) {
        throw badRequest("Mobile number must be 10 digits", { field: "mobile" });
    }
    const kitchen = await GetKitchenById(id);
    if (!kitchen) {
        throw notFound("Kitchen Not Found");
    }
    await assertMobileFree(mobile, kitchen.ownerId);
    await ChefModel.updateOne({ id: kitchen.ownerId }, { mobile });
    const updated = await UpdateKitchen(id, { mobile });
    await clearCache("kitchen");
    return updated;
}
