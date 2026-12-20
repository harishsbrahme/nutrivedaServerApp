import bcrypt from "bcrypt";
import {
    createUser as CreateUser,
    deleteUserById as DeleteUserById,
    getMaxUserId as GetMaxUserId,
    getUserByEmail as GetUserByEmail,
} from "../daos/user.dao.js";
import {
    createKitchen as CreateKitchen,
    getAllKitchens as GetAllKitchens,
    getKitchenById as GetKitchenById,
    getKitchenByOwnerId as GetKitchenByOwnerId,
    getMaxKitchenId as GetMaxKitchenId,
    updateKitchen as UpdateKitchen,
} from "../daos/kitchen.dao.js";
import {
    restoreSkippedOrdersForDay as RestoreSkippedOrdersForDay,
    skipOrdersForDay as SkipOrdersForDay,
} from "../daos/order.dao.js";
import {
    CHEF_ROLE,
    KITCHEN_FOOD_TYPES,
    KITCHEN_MEALS,
    KITCHEN_STATUSES,
    type Kitchen,
    type KitchenStatus,
} from "../models/kitchen.model.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { generateAuthTokens } from "../utils/token.js";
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

export const updateKitchenStatus = async (id: number, input: unknown) => {
    const status = requireOneOf(asBody(input), "status", KITCHEN_STATUSES);
    if (!(await GetKitchenById(id))) {
        throw notFound("Kitchen Not Found");
    }
    return UpdateKitchen(id, { status });
}
