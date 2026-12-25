import mongoose, { Schema } from "mongoose";

/** One send from the admin: what was said, to whom, and how it went. */
const notificationSchema = new Schema(
    {
        id: { type: Number, required: true, unique: true },
        title: { type: String, required: true },
        body: { type: String, required: true },
        link: { type: String, default: "" },
        image: { type: String, default: "" },
        audience: { type: String, default: "" },
        sentBy: { type: String, default: "" },
        recipients: { type: Number, default: 0 },
        withApp: { type: Number, default: 0 },
        delivered: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
    },
    { timestamps: true },
);

/** A person's own copy in the app's notification list. */
const userNotificationSchema = new Schema(
    {
        notificationId: { type: Number, required: true },
        userId: { type: Number, required: true },
        title: { type: String, required: true },
        body: { type: String, required: true },
        link: { type: String, default: "" },
        image: { type: String, default: "" },
        read: { type: Boolean, default: false },
    },
    { timestamps: true },
);
userNotificationSchema.index({ userId: 1, createdAt: -1 });

/** A phone that can receive push messages. One person can have several phones. */
const deviceTokenSchema = new Schema(
    {
        token: { type: String, required: true, unique: true },
        userId: { type: Number, required: true, index: true },
        platform: { type: String, default: "android" },
    },
    { timestamps: true },
);

const NotificationModel = mongoose.model("Notification", notificationSchema);
const UserNotificationModel = mongoose.model("UserNotification", userNotificationSchema);
const DeviceTokenModel = mongoose.model("DeviceToken", deviceTokenSchema);
export { NotificationModel, UserNotificationModel, DeviceTokenModel };
