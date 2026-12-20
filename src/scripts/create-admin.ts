/**
 * Creates an Admin user for the web admin panel.
 *
 *   npm run create:admin -- "Admin Name" admin@example.com StrongPassword123
 *
 * Uses MONGODB_URI from .env, so it works on the same database the server uses.
 */
import "dotenv/config";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { connectDB } from "../config/database.js";
import { createUser, getMaxUserId, getUserByEmail } from "../daos/user.dao.js";
import { EMAIL_PATTERN } from "../utils/validators.js";

const main = async () => {
    const [name, rawEmail, password] = process.argv.slice(2);
    if (!name || !rawEmail || !password) {
        throw new Error('Usage: npm run create:admin -- "Admin Name" admin@example.com Password123');
    }
    const email = rawEmail.toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
        throw new Error("Email is not valid");
    }
    if (password.length < 8) {
        throw new Error("Password must be at least 8 characters");
    }

    await connectDB();
    if (await getUserByEmail(email)) {
        throw new Error(`${email} is already registered. Use a different email for the admin.`);
    }

    const id = (await getMaxUserId()) + 1;
    await createUser({ id, name, email, password: await bcrypt.hash(password, 10), role: "Admin" });
    console.log(`Admin created: ${email} (id ${id})`);
};

main()
    .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
