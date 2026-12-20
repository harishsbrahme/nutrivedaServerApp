import { updateKitchen } from "../daos/kitchen.dao.js";
import { getCatalog } from "./catalog.service.js";
import { getKitchenForOwner } from "./kitchen.service.js";
import { uploadPrivateImage } from "./cloudinary.service.js";
import { DOCUMENT_SLOTS, type DocumentSlot, type Kitchen } from "../models/kitchen.model.js";
import { badRequest } from "../utils/http-error.js";
import {
    asBody,
    FSSAI_PATTERN,
    optionalString,
    requireNumber,
    requireString,
    requireStringArray,
    UPI_PATTERN,
} from "../utils/validators.js";

const PAN_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_PATTERN = /^\d{9,18}$/;

export const getApplication = (ownerId: number) => getKitchenForOwner(ownerId);

const update = async (ownerId: number, changes: Partial<Kitchen>) => {
    const kitchen = await getKitchenForOwner(ownerId);
    return updateKitchen(kitchen.id, changes);
};

export const savePersonal = (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const firstName = requireString(body, "firstName", 2);
    const surname = requireString(body, "surname");
    const address = requireString(body, "address", 5);
    const location = asBody(body.location);
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        throw badRequest("Kitchen location is required", { field: "location" });
    }
    const hasFssai = body.hasFssai === true;
    const fssaiNumber = optionalString(body, "fssaiNumber") ?? "";
    if (hasFssai && !FSSAI_PATTERN.test(fssaiNumber)) {
        throw badRequest("FSSAI number must be 14 digits", { field: "fssaiNumber" });
    }
    return update(ownerId, {
        firstName,
        surname,
        ownerName: `${firstName} ${surname}`,
        location: { latitude, longitude, address },
        hasFssai,
        fssaiNumber: hasFssai ? fssaiNumber : "",
    });
};

export const saveDocument = async (ownerId: number, slot: string, buffer: Buffer | undefined) => {
    if (!DOCUMENT_SLOTS.includes(slot as DocumentSlot)) {
        throw badRequest("Unknown document", { field: "slot" });
    }
    if (!buffer) {
        throw badRequest("Photo is required", { field: "photo" });
    }
    const kitchen = await getKitchenForOwner(ownerId);
    const url = await uploadPrivateImage(buffer, `nutriveda/kitchens/${kitchen.id}`);
    return updateKitchen(kitchen.id, {
        documents: { ...kitchen.documents, [slot]: url },
        ...(slot === "fssaiCertificate" ? { certificatePhoto: url } : {}),
    });
};

/** Saves the kitchen step, keeping the older summary fields in step for orders and menus. */
export const saveKitchenProfile = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const catalog = await getCatalog();
    const pick = (field: string, allowed: string[]) => {
        const chosen = [...new Set(requireStringArray(body, field))].filter((key) => allowed.includes(key));
        if (chosen.length === 0) {
            throw badRequest(`Pick at least one of ${field}`, { field });
        }
        return chosen;
    };
    const kitchenName = requireString(body, "kitchenName", 2);
    const description = optionalString(body, "description");
    const foodTypes = pick("foodTypes", catalog.foodTypes.map((item) => item.key));
    const cookingStyles = pick("cookingStyles", catalog.cookingStyles.map((item) => item.key));
    const mealsServed = pick("mealsServed", catalog.meals.map((item) => item.key));
    const deliveryRadiusKm = requireNumber(body, "deliveryRadiusKm", 0.5);
    const lunch = mealsServed.includes("lunch");
    const dinner = mealsServed.includes("dinner");
    const lunchCapacity = lunch ? requireNumber(body, "lunchCapacity", 1) : 0;
    const dinnerCapacity = dinner ? requireNumber(body, "dinnerCapacity", 1) : 0;
    const prices = asBody(body.pricing);
    const pricing = Object.fromEntries(foodTypes.map((key) => [key, requireNumber(prices, key, 1)]));

    return update(ownerId, {
        profile: {
            kitchenName,
            ...(description ? { description } : {}),
            foodTypes,
            cookingStyles,
            mealsServed,
            lunchCapacity,
            dinnerCapacity,
            pricing,
        },
        foodType: foodTypes.includes("nonVeg") ? "both" : "veg",
        meals: lunch === dinner ? "both" : lunch ? "lunch" : "dinner",
        maxTiffinsPerMeal: Math.max(lunchCapacity, dinnerCapacity),
        deliveryRadiusKm,
        vegPrice: pricing.veg ?? pricing.protein ?? pricing.nonVeg ?? 0,
        ...(pricing.nonVeg ? { nonVegPrice: pricing.nonVeg } : {}),
    });
};

export const saveSpeciality = (ownerId: number, input: unknown) => {
    const speciality = [...new Set(requireStringArray(asBody(input), "speciality"))].slice(0, 12);
    return update(ownerId, { speciality });
};

export const savePayment = (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const check = (field: string, pattern: RegExp, message: string) => {
        const value = requireString(body, field).toUpperCase();
        if (!pattern.test(value)) {
            throw badRequest(message, { field });
        }
        return value;
    };
    const pan = check("pan", PAN_PATTERN, "PAN is not valid");
    const accountNumber = check("accountNumber", ACCOUNT_PATTERN, "Account number must be 9 to 18 digits");
    const ifsc = check("ifsc", IFSC_PATTERN, "IFSC code is not valid");
    const accountHolder = requireString(body, "accountHolder", 2);
    const upiId = optionalString(body, "upiId");
    if (upiId && !UPI_PATTERN.test(upiId)) {
        throw badRequest("UPI ID is not valid", { field: "upiId" });
    }
    return update(ownerId, { payment: { pan, accountHolder, accountNumber, ifsc }, upiId: upiId ?? "" });
};

/** Sends a complete application for admin review. */
export const submitApplication = async (ownerId: number) => {
    const kitchen = await getKitchenForOwner(ownerId);
    const missing = [
        !kitchen.location && "location",
        !kitchen.documents?.aadhaarFront && "aadhaarFront",
        !kitchen.documents?.aadhaarBack && "aadhaarBack",
        !kitchen.documents?.selfie && "selfie",
        !kitchen.profile && "kitchen",
        !kitchen.menuPublished && "menu",
        !kitchen.payment && "payment",
    ].filter(Boolean);
    if (missing.length > 0) {
        throw badRequest(`Complete these first: ${missing.join(", ")}`, { field: missing[0] });
    }
    if (kitchen.status === "approved") {
        return kitchen;
    }
    return updateKitchen(kitchen.id, { status: "pending", submittedAt: new Date() });
};
