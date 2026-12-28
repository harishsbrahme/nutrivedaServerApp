import bcrypt from "bcrypt";
import { createUser, deleteUserById, getMaxUserId } from "../daos/user.dao.js";
import { createKitchen, getKitchenByOwnerId, getMaxKitchenId } from "../daos/kitchen.dao.js";
import { KitchenModel } from "../models/kitchen.schema.js";
import { ChefModel, CustomerModel } from "../models/user.schema.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { badRequest, conflict, unauthorized } from "../utils/http-error.js";
import { generateAuthTokens } from "../utils/token.js";
import { assertEmailVerified, emailInUse, parseVerifiedEmail } from "./emailVerify.service.js";
import { assertMobileFree } from "./mobile.service.js";
import { asBody, MOBILE_PATTERN, optionalString, requireOneOf, requireString } from "../utils/validators.js";

interface Account {
    id: number;
    name: string;
    role: string;
    mobile?: string;
    email?: string;
    emailVerified?: boolean;
    password: string;
}

const session = async (user: Account) => {
    const publicUser = {
        id: user.id,
        name: user.name,
        email: user.email ?? "",
        emailVerified: Boolean(user.emailVerified),
        mobile: user.mobile ?? "",
        role: user.role,
    };
    const kitchen = user.role === CHEF_ROLE ? await getKitchenByOwnerId(user.id) : null;
    return { user: publicUser, kitchen, ...generateAuthTokens(publicUser) };
};

const parseMobile = (body: Record<string, unknown>) => {
    const mobile = requireString(body, "mobile");
    if (!MOBILE_PATTERN.test(mobile)) {
        throw badRequest("Mobile number must be 10 digits", { field: "mobile" });
    }
    return mobile;
};

/** Creates a chef (with an empty draft application) or a customer. */
export const register = async (input: unknown) => {
    const body = asBody(input);
    const role = requireOneOf(body, "role", [CHEF_ROLE, CUSTOMER_ROLE] as const);
    const firstName = requireString(body, "firstName", 2);
    const surname = optionalString(body, "surname") ?? "";
    const mobile = parseMobile(body);
    const password = requireString(body, "password", 8);
    // Email is optional. When it comes with the proof from the code we sent, it is saved as verified
    const email = optionalString(body, "email") ? parseVerifiedEmail(body) : undefined;
    const emailToken = optionalString(body, "emailToken");
    if (email && emailToken) assertEmailVerified(email, role, emailToken);
    if (email && (await emailInUse(email, role))) throw conflict("This email is already registered");

    await assertMobileFree(mobile, undefined, role);
    const name = `${firstName} ${surname}`.trim();
    const user = { id: (await getMaxUserId()) + 1, name, mobile, ...(email ? { email, emailVerified: Boolean(emailToken) } : {}), role, password: await bcrypt.hash(password, 10) };
    await createUser(user);

    if (role === CHEF_ROLE) {
        try {
            await createKitchen({
                id: (await getMaxKitchenId()) + 1,
                ownerId: user.id,
                ownerName: name,
                firstName,
                surname,
                mobile,
                status: "draft",
                leaveDates: [],
            } as never);
        } catch (error) {
            await deleteUserById(user.id);
            throw error;
        }
    }
    return session(user);
};

export const loginWithMobile = async (input: unknown) => {
    const body = asBody(input);
    const mobile = parseMobile(body);
    const password = requireString(body, "password");
    // Chefs and customers have their own tables. Each app says which one it wants, and a request without a role tries both
    const roleWanted = body.role === CHEF_ROLE || body.role === CUSTOMER_ROLE ? body.role : undefined;
    const candidates: Account[] = [];
    if (roleWanted !== CUSTOMER_ROLE) {
        // Kitchens registered the older way keep their number on the kitchen, not on the login
        const kitchen = await KitchenModel.findOne({ mobile }).lean();
        const byMobile = await ChefModel.findOne({ mobile }).lean<Account>();
        const owner = kitchen ? await ChefModel.findOne({ id: kitchen.ownerId }).lean<Account>() : null;
        candidates.push(...[byMobile, owner].filter((chef): chef is Account => Boolean(chef)));
    }
    if (roleWanted !== CHEF_ROLE) {
        const customer = await CustomerModel.findOne({ mobile }).lean<Account>();
        if (customer) candidates.push(customer);
    }
    for (const user of candidates) {
        if (await bcrypt.compare(password, user.password)) return session(user);
    }
    throw unauthorized("Mobile number or password is wrong");
};
