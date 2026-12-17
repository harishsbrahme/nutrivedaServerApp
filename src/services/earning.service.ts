import {
    createEarningIssue as CreateEarningIssue,
    getPayoutsInRange as GetPayoutsInRange,
} from "../daos/earning.dao.js";
import { getOrdersInRange as GetOrdersInRange } from "../daos/order.dao.js";
import type { Kitchen } from "../models/kitchen.model.js";
import type { TiffinOrder } from "../models/order.model.js";
import { currentMonthKey, isMonthKey } from "../utils/date.js";
import { badRequest } from "../utils/http-error.js";
import { asBody, optionalString } from "../utils/validators.js";

const RECENT_DAYS_LIMIT = 7;

interface TiffinTally {
    amount: number;
    tiffins: number;
    veg: number;
    nonVeg: number;
}

const emptyTally = (): TiffinTally => ({ amount: 0, tiffins: 0, veg: 0, nonVeg: 0 });

const addToTally = (tally: TiffinTally, order: TiffinOrder) => {
    tally.amount += order.price;
    tally.tiffins += 1;
    tally[order.foodType === "veg" ? "veg" : "nonVeg"] += 1;
};

const parseMonth = (value: unknown): string => {
    const month = value === undefined ? currentMonthKey() : value;
    if (!isMonthKey(month)) {
        throw badRequest("month must be YYYY-MM", { field: "month" });
    }
    return month;
};

/**
 * Earned = delivered tiffins in the month. Payouts are matched to the oldest
 * delivered tiffins first, so whatever is left over is "due".
 */
export const getEarningSummary = async (kitchen: Kitchen, monthInput: unknown) => {
    const month = parseMonth(monthInput);
    const [year, monthNumber] = month.split("-").map(Number);
    const monthStart = new Date(year ?? 0, (monthNumber ?? 1) - 1, 1);
    const monthEnd = new Date(year ?? 0, monthNumber ?? 1, 1);

    const orders = await GetOrdersInRange(kitchen.id, `${month}-01`, `${month}-31`);
    const delivered = orders
        .filter((order) => order.status === "delivered")
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const payouts = await GetPayoutsInRange(kitchen.id, monthStart, monthEnd);

    const earned = emptyTally();
    const paid = emptyTally();
    const due = emptyTally();
    let payoutLeft = payouts.reduce((sum, payout) => sum + payout.amount, 0);
    const paidAmount = payoutLeft;

    delivered.forEach((order) => {
        addToTally(earned, order);
        if (payoutLeft >= order.price) {
            payoutLeft -= order.price;
            addToTally(paid, order);
        } else {
            addToTally(due, order);
        }
    });

    const byDate = new Map<string, TiffinTally>();
    orders.forEach((order) => {
        if (order.status === "delivered") {
            const tally = byDate.get(order.date) ?? emptyTally();
            addToTally(tally, order);
            byDate.set(order.date, tally);
        }
    });
    kitchen.leaveDates
        .filter((date) => date.startsWith(month) && !byDate.has(date))
        .forEach((date) => byDate.set(date, emptyTally()));

    const recentDays = [...byDate.entries()]
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, RECENT_DAYS_LIMIT)
        .map(([date, tally]) => ({ date, ...tally, onLeave: kitchen.leaveDates.includes(date) }));

    return {
        month,
        prices: { veg: kitchen.vegPrice, nonVeg: kitchen.nonVegPrice ?? null },
        earned,
        paid: { ...paid, amount: paidAmount },
        due: { ...due, amount: Math.max(earned.amount - paidAmount, 0) },
        recentDays,
    };
}

export const reportIssue = async (kitchen: Kitchen, input: unknown) => {
    const body = asBody(input ?? {});
    const month = parseMonth(body.month);
    const message = optionalString(body, "message") ?? "Chef reported a mistake in the earnings";
    await CreateEarningIssue({ kitchenId: kitchen.id, month, message, status: "open" });
    return { message: "We will call you about this" };
}
