import { KitchenModel } from "../models/kitchen.schema.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";
import { ChefModel, CustomerModel } from "../models/user.schema.js";
import { conflict } from "../utils/http-error.js";

/**
 * A number can be used once as a chef and once as a customer.
 * `ownerId` is the account that already owns the number, so saving your own number again is fine.
 */
export const isMobileTaken = async (mobile: string, ownerId?: number, role: string = CHEF_ROLE) => {
    const table = role === CHEF_ROLE ? ChefModel : CustomerModel;
    const [kitchen, user] = await Promise.all([
        role === CHEF_ROLE ? KitchenModel.exists(ownerId === undefined ? { mobile } : { mobile, ownerId: { $ne: ownerId } }) : null,
        table.exists(ownerId === undefined ? { mobile } : { mobile, id: { $ne: ownerId } }),
    ]);
    return Boolean(kitchen || user);
};

export const assertMobileFree = async (mobile: string, ownerId?: number, role: string = CHEF_ROLE) => {
    if (await isMobileTaken(mobile, ownerId, role)) {
        throw conflict("This mobile number is already registered");
    }
};
