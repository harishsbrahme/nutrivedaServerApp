import mongoose, { Schema } from "mongoose";

/** An animation the admin adds for the customer app. The app shows the section only when one is active. */
const lottieSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        title: { type: String, required: true },
        url: { type: String, required: true },
        position: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
    },
    { timestamps: true },
);

const LottieModel = mongoose.model("Lottie", lottieSchema);
export { lottieSchema, LottieModel };
