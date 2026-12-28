import { ChefModel, CustomerModel, UserModel } from "../models/user.schema.js";
import type { User } from "../models/user.model.js";

const ALL_TABLES = [UserModel, ChefModel, CustomerModel];

/** Finds the login in whichever table holds it. */
const findAccount = async (filter: Record<string, unknown>) => {
    for (const table of ALL_TABLES) {
        const found = await table.findOne(filter);
        if (found) return found;
    }
    return null;
};

/** Moves chefs and customers saved earlier in the admin table into their own tables. Safe to run again. */
export const moveAccountsToOwnTables = async () => {
    for (const [table, roles] of [[ChefModel, ["Chef"]], [CustomerModel, ["Customer", "User"]]] as const) {
        const old = await UserModel.find({ role: { $in: roles } }).lean();
        for (const account of old) {
            if (!(await table.exists({ id: account.id }))) await table.collection.insertOne(account);
            await UserModel.deleteOne({ _id: account._id });
        }
        if (old.length > 0) console.log(`Moved ${old.length} ${roles[0]} logins to their own table`);
    }
};

const updateAccount = async (id: number, changes: Record<string, unknown>) => {
    for (const table of ALL_TABLES) {
        const updated = await table.findOneAndUpdate({ id }, changes, { new: true });
        if (updated) return updated;
    }
    return null;
};

export const getallUsers = async () => {
    //  const user1: User = {
    //     id: 1,
    //     name: "Harish",
    //     email: 'harish@gmail.com'
    // };
    //  const user2: User = {
    //     id: 2,
    //     name: "rahul",
    //     email: 'rahul@gmail.com'
    // };
    //     return [user1,user2];

    const lists = await Promise.all(ALL_TABLES.map((table) => table.find().select({id:1,name:1,email:1})));
    return lists.flat();
}

export const getUserById = async(id: number) => {
    try {
        return await findAccount({id});
    } catch (err) {
        throw err;
    }
}

export const createUser = async (userDetails: any) => {
    try {
        const table = userDetails.role === "Chef" ? ChefModel : userDetails.role === "Customer" || userDetails.role === "User" ? CustomerModel : UserModel;
        const newUser = await table.create(userDetails);
        return newUser;
    } catch (err: any) {
        throw err;
    }
}

export const getUserByEmail = async(email:string) => {
    try {
        return await findAccount({email});
    } catch (err) {
        throw err;
    }
}

export const updateResetToken = async (userDetails: any) => {
    const updateDetails = {
        resetToken: userDetails.resetToken,
        resetTokenExpiry: userDetails.resetTokenExpiry
    }
    try {
        const newUser = await updateAccount(userDetails.id, updateDetails);
        return newUser;
    } catch (err) {
        throw err;
    }
}
export const resetPassword = async (userDetails: any) => {
    try {
        const updateDetails = {
            password: userDetails.updatedPassword,
        }
        const newUser:any = await updateAccount(userDetails.id, updateDetails);
        const tokenrestUser = await clearResetTokenDetails(newUser.id)
        return tokenrestUser;
    } catch (err) {
        throw err;
    }
}
async function clearResetTokenDetails(id: any) {
    const updateDetails = {
        resetToken: '',
        resetTokenExpiry: new Date()
    }
    const newUser = await updateAccount(id, updateDetails);
    return newUser;
}
export const getMaxUserId = async (): Promise<number> => {
    const last = await Promise.all(ALL_TABLES.map((table) => table.findOne().sort({ id: -1 }).select({ id: 1 }).lean()));
    return Math.max(0, ...last.map((account) => account?.id ?? 0));
}

export const deleteUserById = async (id: number) => {
    return Promise.all(ALL_TABLES.map((table) => table.deleteOne({ id })));
}
