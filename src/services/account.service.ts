import bcrypt from "bcrypt";
import { createUser, deleteUserById, getMaxUserId } from "../daos/user.dao.js";
import { createKitchen, getKitchenByOwnerId, getMaxKitchenId } from "../daos/kitchen.dao.js";
import { KitchenModel } from "../models/kitchen.schema.js";
import { UserModel } from "../models/user.schema.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { badRequest, conflict, unauthorized } from "../utils/http-error.js";
import { generateAuthTokens } from "../utils/token.js";
import { assertMobileFree } from "./mobile.service.js";
import { asBody, MOBILE_PATTERN, optionalString, requireOneOf, requireString } from "../utils/validators.js";

interface Account {
    id: number;
    name: string;
    role: string;
    mobile?: string;
    email?: string;
    password: string;
}

const session = async (user: Account) => {
    const publicUser = {
        id: user.id,
        name: user.name,
        email: user.email ?? "",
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

    await assertMobileFree(mobile);
    const name = `${firstName} ${surname}`.trim();
    const user = { id: (await getMaxUserId()) + 1, name, mobile, role, password: await bcrypt.hash(password, 10) };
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
    // Kitchens registered the older way keep their number on the kitchen, not on the login
    const kitchen = await KitchenModel.findOne({ mobile }).lean();
    const owner = kitchen ? await UserModel.findOne({ id: kitchen.ownerId }).lean<Account>() : null;
    const candidates = [await UserModel.findOne({ mobile }).lean<Account>(), owner].filter((user): user is Account => Boolean(user));
    for (const user of candidates) {
        if (await bcrypt.compare(password, user.password)) return session(user);
    }
    throw unauthorized("Mobile number or password is wrong");
};
