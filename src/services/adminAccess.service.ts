import bcrypt from "bcrypt";
import { createUser, getMaxUserId, getUserByEmail } from "../daos/user.dao.js";
import { UserModel } from "../models/user.schema.js";
import { badRequest, conflict, notFound } from "../utils/http-error.js";
import { asBody, EMAIL_PATTERN, requireString, requireStringArray } from "../utils/validators.js";

export const ADMIN_AREAS = ["dashboard", "kitchens", "orders", "users", "menu", "settings", "animations", "notifications", "admins"] as const;

const EVERYTHING = ADMIN_AREAS.flatMap((area) => [`${area}:view`, `${area}:edit`]);

/** Admins without a saved list (the first admins) can do everything. Edit includes view. */
export const getAccess = (permissions?: string[] | null) => {
    if (!permissions) return EVERYTHING;
    return [...new Set(permissions.flatMap((item) => (item.endsWith(":edit") ? [item, item.replace(":edit", ":view")] : [item])))];
};

const parsePermissions = (body: Record<string, unknown>) => {
    const permissions = requireStringArray(body, "permissions");
    if (permissions.some((item) => !EVERYTHING.includes(item))) {
        throw badRequest("Unknown access", { field: "permissions" });
    }
    return permissions;
};

const toAdmin = (user: { id: number; name: string; email?: string | null; permissions?: string[] | null | undefined }) => ({
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    fullAccess: !user.permissions,
    access: getAccess(user.permissions),
});

export const getMyAccess = async (userId: number) => {
    const user = await UserModel.findOne({ id: userId }).lean();
    return { access: getAccess(user?.permissions) };
};

export const listAdmins = async () => {
    const admins = await UserModel.find({ role: "Admin" }).sort({ id: 1 }).lean();
    return admins.map(toAdmin);
};

export const createAdmin = async (input: unknown) => {
    const body = asBody(input);
    const name = requireString(body, "name", 3);
    const email = requireString(body, "email").toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw badRequest("Email is not valid", { field: "email" });
    const password = requireString(body, "password", 8);
    const permissions = parsePermissions(body);
    if (await getUserByEmail(email)) throw conflict("Email is already registered");

    const id = (await getMaxUserId()) + 1;
    const admin = await createUser({ id, name, email, password: await bcrypt.hash(password, 10), role: "Admin", permissions });
    return toAdmin(admin);
};

export const updateAccess = async (id: number, myId: number, input: unknown) => {
    if (id === myId) throw badRequest("You cannot change your own access");
    const permissions = parsePermissions(asBody(input));
    const admin = await UserModel.findOneAndUpdate({ id, role: "Admin" }, { permissions }, { new: true }).lean();
    if (!admin) throw notFound("Admin not found");
    return toAdmin({ ...admin, permissions });
};

/** Takes admin access away completely; the account stays as an ordinary user. */
export const removeAdmin = async (id: number, myId: number) => {
    if (id === myId) throw badRequest("You cannot remove yourself");
    const admin = await UserModel.findOneAndUpdate({ id, role: "Admin" }, { role: "User", $unset: { permissions: 1 } });
    if (!admin) throw notFound("Admin not found");
};


