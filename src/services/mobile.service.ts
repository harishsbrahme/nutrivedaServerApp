import { KitchenModel } from "../models/kitchen.schema.js";
import { UserModel } from "../models/user.schema.js";
import { conflict } from "../utils/http-error.js";

/**
 * A mobile number belongs to one account and one kitchen.
 * `ownerId` is the account that already owns the number, so saving your own number again is fine.
 */
export const isMobileTaken = async (mobile: string, ownerId?: number) => {
    const [kitchen, user] = await Promise.all([
        KitchenModel.exists(ownerId === undefined ? { mobile } : { mobile, ownerId: { $ne: ownerId } }),
        UserModel.exists(ownerId === undefined ? { mobile } : { mobile, id: { $ne: ownerId } }),
    ]);
    return Boolean(kitchen || user);
};

export const assertMobileFree = async (mobile: string, ownerId?: number) => {
    if (await isMobileTaken(mobile, ownerId)) {
        throw conflict("This mobile number is already registered");
    }
};
