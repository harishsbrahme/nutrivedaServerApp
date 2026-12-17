import { badRequest } from "./http-error.js";

type Body = Record<string, unknown>;

export const asBody = (value: unknown): Body => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        throw badRequest("Invalid request data");
    }
    return value as Body;
};

export const requireString = (body: Body, field: string, minLength = 1): string => {
    const value = body[field];
    if (typeof value !== "string" || value.trim().length < minLength) {
        throw badRequest(`${field} is required`, { field });
    }
    return value.trim();
};

export const optionalString = (body: Body, field: string): string | undefined => {
    const value = body[field];
    if (value === undefined || value === null || value === "") {
        return undefined;
    }
    if (typeof value !== "string") {
        throw badRequest(`${field} must be text`, { field });
    }
    return value.trim();
};

export const requireNumber = (body: Body, field: string, min = 0): number => {
    const value = typeof body[field] === "string" ? Number(body[field]) : body[field];
    if (typeof value !== "number" || Number.isNaN(value) || value < min) {
        throw badRequest(`${field} must be a number of at least ${min}`, { field });
    }
    return value;
};

export const requireOneOf = <T extends string>(body: Body, field: string, allowed: readonly T[]): T => {
    const value = body[field];
    if (typeof value !== "string" || !allowed.includes(value as T)) {
        throw badRequest(`${field} must be one of ${allowed.join(", ")}`, { field });
    }
    return value as T;
};

export const requireStringArray = (body: Body, field: string): string[] => {
    const value = body[field];
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
        throw badRequest(`${field} must be a list of text`, { field });
    }
    return value.map((item: string) => item.trim()).filter((item) => item.length > 0);
};

export const parseId = (value: unknown): number => {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
        throw badRequest("Invalid id");
    }
    return id;
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MOBILE_PATTERN = /^[6-9]\d{9}$/;
export const FSSAI_PATTERN = /^\d{14}$/;
export const UPI_PATTERN = /^[\w.-]{2,}@[a-zA-Z]{2,}$/;
