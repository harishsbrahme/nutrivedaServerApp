import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/jwt.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { EmailOtpModel } from "../models/emailOtp.schema.js";
import { ChefModel, CustomerModel } from "../models/user.schema.js";
import { badRequest, conflict, HttpError, unauthorized } from "../utils/http-error.js";
import { asBody, EMAIL_PATTERN, requireOneOf, requireString } from "../utils/validators.js";
import { sendEmail } from "./email.service.js";

const OTP_MINUTES = 10;
const RESEND_SECONDS = 30;
const MAX_ATTEMPTS = 5;

const parseEmail = (body: Record<string, unknown>) => {
    const email = requireString(body, "email").toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw badRequest("Email is not valid", { field: "email" });
    return email;
};

export const emailInUse = (email: string, role: string, exceptId?: number) =>
    (role === CHEF_ROLE ? ChefModel : CustomerModel).exists({
        email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
        ...(exceptId === undefined ? {} : { id: { $ne: exceptId } }),
    });

/** Sends a 6 digit code to the email. Asking again within 30 seconds is refused. */
export const sendEmailOtp = async (input: unknown, ownerId?: number) => {
    const body = asBody(input);
    const email = parseEmail(body);
    const role = requireOneOf(body, "role", [CHEF_ROLE, CUSTOMER_ROLE] as const);
    if (await emailInUse(email, role, ownerId)) throw conflict("This email is already registered");

    const last = await EmailOtpModel.findOne({ email, role }).lean();
    if (last && Date.now() - last.sentAt.getTime() < RESEND_SECONDS * 1000) {
        throw new HttpError(429, `Wait ${RESEND_SECONDS} seconds before asking for a new code`);
    }
    const code = String(crypto.randomInt(100000, 1000000));
    await EmailOtpModel.findOneAndUpdate(
        { email, role },
        { codeHash: await bcrypt.hash(code, 8), attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + OTP_MINUTES * 60 * 1000) },
        { upsert: true },
    );
    // Tests run with EMAIL_DRY_RUN=true so no mail goes out and the code comes back in the reply
    if (process.env.EMAIL_DRY_RUN === "true") return { sent: true, expiresInMinutes: OTP_MINUTES, devCode: code };
    try {
        await sendEmail(email, "Your GharSe verification code", `Your verification code is ${code}. It works for ${OTP_MINUTES} minutes. Do not share it with anyone.`);
    } catch (error) {
        console.error("Verification email failed:", error instanceof Error ? error.message : error);
        throw new HttpError(502, "We could not send the email right now. Please try again in a while");
    }
    return { sent: true, expiresInMinutes: OTP_MINUTES };
};

/** Checks the code and gives back a token that proves the email, which sign-up asks for. */
export const verifyEmailOtp = async (input: unknown) => {
    const body = asBody(input);
    const email = parseEmail(body);
    const role = requireOneOf(body, "role", [CHEF_ROLE, CUSTOMER_ROLE] as const);
    const code = requireString(body, "code");
    const saved = await EmailOtpModel.findOne({ email, role });
    if (!saved || saved.expiresAt < new Date()) throw badRequest("The code has expired. Ask for a new one", { field: "code" });
    if (saved.attempts >= MAX_ATTEMPTS) throw badRequest("Too many wrong tries. Ask for a new code", { field: "code" });
    if (!(await bcrypt.compare(code, saved.codeHash))) {
        await EmailOtpModel.updateOne({ _id: saved._id }, { $inc: { attempts: 1 } });
        throw badRequest("The code is wrong", { field: "code" });
    }
    await EmailOtpModel.deleteOne({ _id: saved._id });
    return { emailToken: jwt.sign({ type: "email-verified", email, role }, JWT_SECRET, { expiresIn: "30m" }) };
};

/** Used by sign-up: the email must be the one that was just verified for this role. */
export const assertEmailVerified = (email: string, role: string, emailToken: string) => {
    try {
        const proof = jwt.verify(emailToken, JWT_SECRET) as { type?: string; email?: string; role?: string };
        if (proof.type === "email-verified" && proof.email === email && proof.role === role) return;
    } catch {
        // falls through to the error below
    }
    throw unauthorized("Verify your email first");
};

export const parseVerifiedEmail = parseEmail;

/** The signed-in chef or customer. Old customers are saved with the role "User". */
const myTable = (user: { id: number; role: string }) => {
    const role = user.role === CHEF_ROLE ? CHEF_ROLE : user.role === CUSTOMER_ROLE || user.role === "User" ? CUSTOMER_ROLE : undefined;
    if (!role) throw badRequest("Only chefs and customers have an email to verify");
    return { role, table: role === CHEF_ROLE ? ChefModel : CustomerModel };
};

export const getMyEmail = async (user: { id: number; role: string }) => {
    const { table } = myTable(user);
    const me = await table.findOne({ id: user.id }).lean();
    return { email: me?.email ?? "", emailVerified: Boolean(me?.emailVerified) };
};

/** Sends a code to the email in the request, or to the one already saved on the account. */
export const sendMyEmailOtp = async (user: { id: number; role: string }, input: unknown) => {
    const { role } = myTable(user);
    const body = asBody(input);
    const email = typeof body.email === "string" && body.email ? body.email : (await getMyEmail(user)).email;
    return sendEmailOtp({ email, role }, user.id);
};

/** Checks the code, then saves the email on the account as verified. */
export const verifyMyEmailOtp = async (user: { id: number; role: string }, input: unknown) => {
    const { role, table } = myTable(user);
    const body = asBody(input);
    const email = parseEmail(body);
    await verifyEmailOtp({ email, role, code: body.code });
    if (await emailInUse(email, role, user.id)) throw conflict("This email is already registered");
    await table.updateOne({ id: user.id }, { email, emailVerified: true });
    return { email, emailVerified: true };
};
