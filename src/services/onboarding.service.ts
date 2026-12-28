import { updateKitchen } from "../daos/kitchen.dao.js";
import { getCatalog } from "./catalog.service.js";
import { getMasterMenu } from "./masterMenu.service.js";
import { getKitchenForOwner } from "./kitchen.service.js";
import { uploadPrivateImage } from "./cloudinary.service.js";
import { DOCUMENT_SLOTS, PACKAGING_TYPES, type DocumentSlot, type Kitchen, type OperatingDay } from "../models/kitchen.model.js";
import { badRequest } from "../utils/http-error.js";
import {
    asBody,
    FSSAI_PATTERN,
    MOBILE_PATTERN,
    optionalString,
    requireNumber,
    requireOneOf,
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

export const savePersonal = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const kitchenName = optionalString(body, "kitchenName");
    if (kitchenName !== undefined && kitchenName.length < 2) throw badRequest("Kitchen name is required", { field: "kitchenName" });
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
    const kitchen = await getKitchenForOwner(ownerId);
    return update(ownerId, {
        firstName,
        surname,
        ownerName: `${firstName} ${surname}`,
        location: { latitude, longitude, address },
        hasFssai,
        fssaiNumber: hasFssai ? fssaiNumber : "",
        ...(kitchenName ? { profile: { ...(kitchen.profile ?? noProfile), kitchenName } } : {}),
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

const noProfile = { foodTypes: [], cookingStyles: [], mealsServed: [], lunchCapacity: 0, dinnerCapacity: 0, pricing: {} };

/** Saves the kitchen step, keeping the older summary fields in step for orders and menus. */
export const saveKitchenProfile = async (ownerId: number, input: unknown) => {
    const body = asBody(input);
    const kitchen = await getKitchenForOwner(ownerId);
    const [catalog, master] = await Promise.all([getCatalog(), getMasterMenu(true)]);
    const pick = (field: string, allowed: string[]) => {
        const chosen = [...new Set(requireStringArray(body, field))].filter((key) => allowed.includes(key));
        if (chosen.length === 0) {
            throw badRequest(`Pick at least one of ${field}`, { field });
        }
        return chosen;
    };
    const kitchenName = optionalString(body, "kitchenName") ?? kitchen.profile?.kitchenName;
    if (!kitchenName) throw badRequest("Kitchen name is required", { field: "kitchenName" });
    const description = optionalString(body, "description");
    const foodTypes = pick("foodTypes", catalog.foodTypes.map((item) => item.key));
    const cookingStyles = pick("cookingStyles", catalog.cookingStyles.map((item) => item.key));

    const packageIds = master.packages.map((pack) => pack.id);
    const servedPackages = [...new Set(asList(body.servedPackages).map(Number))].filter((id) => packageIds.includes(id));
    if (servedPackages.length === 0) throw badRequest("Pick at least one meal you serve", { field: "servedPackages" });
    const capacities = asBody(body.packageCapacity);
    const packageCapacity = Object.fromEntries(servedPackages.map((id) => [String(id), requireNumber(capacities, String(id), 1)]));

    const operatingDays: OperatingDay[] = asList(body.operatingDays).map((entry) => {
        const row = asBody(entry);
        const day = Number(row.day);
        const shifts = [...new Set(asList(row.shifts))].filter((shift): shift is "lunch" | "dinner" => shift === "lunch" || shift === "dinner");
        const diet = requireOneOf(row, "diet", ["veg", "nonVeg", "both"] as const);
        if (!Number.isInteger(day) || day < 0 || day > 6) throw badRequest("A day is not valid", { field: "operatingDays" });
        if (diet !== "veg" && !foodTypes.includes("nonVeg")) throw badRequest("Non-veg is not one of the things you cook", { field: "operatingDays" });
        return { day, shifts, packageIds: asList(row.packageIds).map(Number).filter((id) => servedPackages.includes(id)), diet };
    });
    if (!operatingDays.some((entry) => entry.shifts.length > 0)) throw badRequest("Pick at least one day and meal time", { field: "operatingDays" });
    const lunch = operatingDays.some((entry) => entry.shifts.includes("lunch"));
    const dinner = operatingDays.some((entry) => entry.shifts.includes("dinner"));
    const lunchCapacity = requireNumber(body, "lunchCapacity", lunch ? 1 : 0);
    const dinnerCapacity = requireNumber(body, "dinnerCapacity", dinner ? 1 : 0);
    const deliveryRadiusKm = requireNumber(body, "deliveryRadiusKm", 0.5);

    const packagingBody = body.packaging === undefined ? {} : asBody(body.packaging);
    const packagingTypes = [...new Set(asList(packagingBody.types))].filter((type): type is string => PACKAGING_TYPES.some((allowed) => allowed === type));
    const packagingNote = optionalString(packagingBody, "note") ?? "";
    if (packagingTypes.length === 0) throw badRequest("Pick how you pack the food", { field: "packaging" });
    if (packagingNote.length > 200) throw badRequest("The packaging note can be 200 letters", { field: "packaging" });

    const deliveryMembers = asList(body.deliveryMembers).slice(0, 3).map((entry) => {
        const row = asBody(entry);
        const mobile = requireString(row, "mobile");
        const emergencyMobile = requireString(row, "emergencyMobile");
        if (!MOBILE_PATTERN.test(mobile) || !MOBILE_PATTERN.test(emergencyMobile)) throw badRequest("Delivery member mobile numbers must be 10 digits", { field: "deliveryMembers" });
        return { name: requireString(row, "name", 2), mobile, emergencyMobile };
    });

    const mealsServed = [...(lunch ? ["lunch"] : []), ...(dinner ? ["dinner"] : [])];
    return update(ownerId, {
        profile: {
            ...(kitchen.profile ?? noProfile),
            kitchenName,
            ...(description ? { description } : {}),
            foodTypes,
            cookingStyles,
            mealsServed,
            lunchCapacity,
            dinnerCapacity,
            servedPackages,
            packageCapacity,
            operatingDays,
            packaging: { types: packagingTypes, note: packagingNote },
        },
        deliveryMembers,
        foodType: foodTypes.includes("nonVeg") ? "both" : "veg",
        meals: lunch === dinner ? "both" : lunch ? "lunch" : "dinner",
        maxTiffinsPerMeal: Math.max(lunchCapacity, dinnerCapacity),
        deliveryRadiusKm,
    });
};

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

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
    if (body.consent !== true) throw badRequest("Please accept the terms to continue", { field: "consent" });
    return update(ownerId, { payment: { pan, accountHolder, accountNumber, ifsc }, upiId: upiId ?? "", termsAcceptedAt: new Date() });
};

/** Sends a complete application for admin review. */
export const submitApplication = async (ownerId: number) => {
    const kitchen = await getKitchenForOwner(ownerId);
    const missing = [
        !kitchen.location && "location",
        !kitchen.documents?.aadhaarFront && "aadhaarFront",
        !kitchen.documents?.aadhaarBack && "aadhaarBack",
        !kitchen.documents?.selfie && "selfie",
        !kitchen.profile?.foodTypes.length && "kitchen",
        !kitchen.menuPublished && "menu",
        !kitchen.payment && "payment",
    ].filter(Boolean);
    if (missing.length > 0) {
        throw badRequest(`Complete these first: ${missing.join(", ")}`, { field: missing[0] });
    }
    if (kitchen.status === "approved") {
        return kitchen;
    }
    return updateKitchen(kitchen.id, { status: "pending", submittedAt: new Date(), reviewIssues: [], statusReason: "" });
};

/** After approval the chef taps "Go Live" once to open the dashboard. */
export const goLive = async (ownerId: number) => {
    const kitchen = await getKitchenForOwner(ownerId);
    if (kitchen.status !== "approved") throw badRequest("Your kitchen is not approved yet");
    return kitchen.liveAt ? kitchen : updateKitchen(kitchen.id, { liveAt: new Date() });
};
