/**
 * Development helper: creates sample tiffin orders (and one payout) for a chef,
 * so the Today and Money screens of the NutrivedaChef app have data to show.
 *
 *   npm run seed:orders -- chef@example.com
 *
 * It only adds records for the kitchen owned by that email.
 */
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/database.js";
import { getUserByEmail } from "../daos/user.dao.js";
import { getKitchenByOwnerId } from "../daos/kitchen.dao.js";
import { createOrders, getMaxOrderId } from "../daos/order.dao.js";
import { PayoutModel } from "../models/earning.schema.js";
import type { TiffinOrder } from "../models/order.model.js";
import { addDays, todayKey } from "../utils/date.js";

const ADDRESSES = ["Office, 2nd floor", "Building 4, at the gate", "Office reception", "Flat 302", "Shop 12, main road", "Hostel room 21"];
const PAST_DAYS = 10;

const main = async () => {
    const email = process.argv[2]?.toLowerCase();
    if (!email) {
        throw new Error("Usage: npm run seed:orders -- <chef email>");
    }
    await connectDB();
    const user = await getUserByEmail(email);
    if (!user) {
        throw new Error(`No user with email ${email}`);
    }
    const kitchen = await getKitchenByOwnerId(user.id);
    if (!kitchen) {
        throw new Error(`${email} has no kitchen. Register it from the app first.`);
    }

    let nextId = (await getMaxOrderId()) + 1;
    const orders: TiffinOrder[] = [];
    const today = todayKey();
    const allowNonVeg = kitchen.foodType === "both";

    for (let offset = -PAST_DAYS; offset <= 1; offset += 1) {
        const date = addDays(today, offset);
        const count = 6 + ((offset + PAST_DAYS) % 4);
        for (let n = 0; n < count; n += 1) {
            const nonVeg = allowNonVeg && n % 3 === 1;
            orders.push({
                id: nextId++,
                kitchenId: kitchen.id,
                customerName: `Customer ${String.fromCharCode(65 + n)}`,
                address: ADDRESSES[n % ADDRESSES.length]!,
                date,
                meal: n % 4 === 3 ? "dinner" : "lunch",
                foodType: nonVeg ? "nonVeg" : "veg",
                price: nonVeg ? (kitchen.nonVegPrice ?? kitchen.vegPrice) : kitchen.vegPrice,
                status: offset < 0 ? (n === count - 1 ? "skipped" : "delivered") : "scheduled",
            });
        }
    }
    await createOrders(orders);

    const deliveredTotal = orders.filter((o) => o.status === "delivered").reduce((sum, o) => sum + o.price, 0);
    await PayoutModel.create({ kitchenId: kitchen.id, amount: Math.round(deliveredTotal * 0.6), paidAt: new Date(), reference: "seed" });
    console.log(`Created ${orders.length} sample orders and 1 payout for kitchen ${kitchen.id}.`);
};

main()
    .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
