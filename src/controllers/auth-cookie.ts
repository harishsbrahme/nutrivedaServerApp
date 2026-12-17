import type { CookieOptions } from "express";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const REFRESH_COOKIE_OPTIONS: CookieOptions = {
    httpOnly: true,
    maxAge: SEVEN_DAYS_MS,
    sameSite: "lax",
};
