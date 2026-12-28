import mongoose, { Schema } from "mongoose";

/** A code sent to an email address while someone signs up. It deletes itself after it expires. */
const emailOtpSchema = new Schema({
    email: { type: String, required: true },
    role: { type: String, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    sentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
emailOtpSchema.index({ email: 1, role: 1 }, { unique: true });

export const EmailOtpModel = mongoose.model("EmailOtp", emailOtpSchema);
