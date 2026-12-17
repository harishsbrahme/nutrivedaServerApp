import { EarningIssueModel, PayoutModel } from "../models/earning.schema.js";
import type { EarningIssue, Payout } from "../models/earning.model.js";

export const getPayoutsInRange = async (kitchenId: number, from: Date, to: Date) => {
    return PayoutModel.find({ kitchenId, paidAt: { $gte: from, $lt: to } }).sort({ paidAt: -1 }).lean<Payout[]>();
}

export const createEarningIssue = async (issue: EarningIssue) => {
    return EarningIssueModel.create(issue);
}
