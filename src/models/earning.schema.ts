import mongoose, { Schema } from "mongoose";

const payoutSchema = new Schema(
    {
        kitchenId: { type: Number, required: true },
        amount: { type: Number, required: true },
        paidAt: { type: Date, required: true },
        reference: { type: String },
    },
    { timestamps: true },
);
payoutSchema.index({ kitchenId: 1, paidAt: -1 });

const earningIssueSchema = new Schema(
    {
        kitchenId: { type: Number, required: true },
        month: { type: String, required: true },
        message: { type: String, required: true },
        status: { type: String, enum: ["open", "resolved"], default: "open" },
    },
    { timestamps: true },
);

const PayoutModel = mongoose.model("Payout", payoutSchema);
const EarningIssueModel = mongoose.model("EarningIssue", earningIssueSchema);
export { payoutSchema, earningIssueSchema, PayoutModel, EarningIssueModel };
