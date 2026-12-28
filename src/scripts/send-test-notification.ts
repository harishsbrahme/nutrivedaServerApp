/**
 * Sends a test notification to everyone who has a mobile number, as a chef or as a customer.
 *
 *   npm run send:notification -- 9766548216 "Test" "Hello from GharSe" orders
 *
 * The last word (a screen to open when tapped) is optional. Uses MONGODB_URI and
 * FIREBASE_SERVICE_ACCOUNT from .env, so it works on the same database the server uses.
 */
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/database.js";
import { KitchenModel } from "../models/kitchen.schema.js";
import { ChefModel, CustomerModel } from "../models/user.schema.js";
import { sendNotification } from "../services/notification.service.js";

const main = async () => {
    const [mobile, title, body, link] = process.argv.slice(2);
    if (!mobile || !title || !body) {
        throw new Error('Usage: npm run send:notification -- 9766548216 "Title" "Message" [screen]');
    }

    await connectDB();
    const users = [...(await ChefModel.find({ mobile }, { _id: 0, id: 1 }).lean()), ...(await CustomerModel.find({ mobile }, { _id: 0, id: 1 }).lean())];
    const kitchens = await KitchenModel.find({ mobile }, { _id: 0, ownerId: 1 }).lean();
    const userIds = [...new Set([...users.map((user) => user.id), ...kitchens.map((kitchen) => kitchen.ownerId)])];
    if (userIds.length === 0) {
        throw new Error(`No account uses ${mobile}`);
    }

    const result = await sendNotification("Test script", { title, body, link, userIds, audience: `Test to ${mobile}` });
    console.log(`Sent to ${result.recipients} account(s), ${result.withApp} with the app installed.`);
    console.log(result.pushOn ? `Push: ${result.delivered} delivered, ${result.failed} failed.` : "Push is not set up yet, so it was saved in the app's notification list only.");
};

main()
    .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
