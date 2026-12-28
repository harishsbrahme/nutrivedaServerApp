import { randomUUID } from "node:crypto";
import { KitchenModel } from "../models/kitchen.schema.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { DeviceTokenModel, NotificationModel, UserNotificationModel } from "../models/notification.schema.js";
import { TiffinOrderModel } from "../models/order.schema.js";
import { ChefModel, CustomerModel } from "../models/user.schema.js";
import { badRequest, notFound } from "../utils/http-error.js";
import { asBody, optionalString, requireString } from "../utils/validators.js";
import { uploadImageBuffer } from "./cloudinary.service.js";
import { pushIsOn, sendPush } from "./push.service.js";

// "User" is the role of customers who signed up before the GharSe apps

// Screens a notification can open. Each app opens the ones it has and ignores the rest.
const LINK_PATTERN = /^(home|orders|profile|menu|money|settings|kitchen\/\d+)$/;

const MAX_RECIPIENTS = 5000;

export const registerDevice = async (userId: number, input: unknown) => {
    const body = asBody(input);
    const token = requireString(body, "token", 20);
    const platform = optionalString(body, "platform") === "ios" ? "ios" : "android";
    await DeviceTokenModel.findOneAndUpdate({ token }, { token, userId, platform }, { upsert: true });
};

export const removeDevice = async (input: unknown) => {
    await DeviceTokenModel.deleteOne({ token: requireString(asBody(input), "token", 20) });
};

/** The notification list shown inside the app, newest first. */
export const getMyNotifications = async (userId: number) => {
    const [items, unread] = await Promise.all([
        UserNotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(50).lean(),
        UserNotificationModel.countDocuments({ userId, read: false }),
    ]);
    return {
        unread,
        items: items.map((item) => ({ id: String(item._id), title: item.title, body: item.body, link: item.link, image: item.image ?? "", read: item.read, createdAt: item.createdAt })),
    };
};

export const markRead = async (userId: number, id: string) => {
    if (!/^[a-f\d]{24}$/i.test(id)) throw notFound("Notification not found");
    const found = await UserNotificationModel.findOneAndUpdate({ _id: id, userId }, { read: true });
    if (!found) throw notFound("Notification not found");
};

export const deleteNotification = async (userId: number, id: string) => {
    if (!/^[a-f\d]{24}$/i.test(id)) throw notFound("Notification not found");
    const found = await UserNotificationModel.findOneAndDelete({ _id: id, userId });
    if (!found) throw notFound("Notification not found");
};

export const clearNotifications = async (userId: number) => {
    await UserNotificationModel.deleteMany({ userId });
};

export const markAllRead = async (userId: number) => {
    await UserNotificationModel.updateMany({ userId, read: false }, { read: true });
};

/** Everyone an admin can send to, with what the filters on the web page need. */
export const listRecipients = async () => {
    const [chefs, customers, kitchens, tokens, orders] = await Promise.all([
        ChefModel.find({}, { _id: 0, id: 1, name: 1, mobile: 1, role: 1 }).lean(),
        CustomerModel.find({}, { _id: 0, id: 1, name: 1, mobile: 1, role: 1 }).lean(),
        KitchenModel.find({}, { _id: 0, ownerId: 1, mobile: 1, status: 1, "profile.kitchenName": 1 }).lean(),
        DeviceTokenModel.distinct("userId"),
        TiffinOrderModel.aggregate<{ _id: number; orders: number; lastOrder: string }>([
            { $match: { customerId: { $ne: null } } },
            { $group: { _id: "$customerId", orders: { $sum: 1 }, lastOrder: { $max: "$date" } } },
        ]),
    ]);
    const kitchenOf = new Map(kitchens.map((kitchen) => [kitchen.ownerId, kitchen]));
    const hasApp = new Set(tokens);
    const orderOf = new Map(orders.map((order) => [order._id, order]));
    const users = [...chefs, ...customers].sort((a, b) => a.id - b.id);
    return users.map((user) => ({
        id: user.id,
        name: user.name,
        // Chefs who signed up the older way have their number on the kitchen only
        mobile: user.mobile ?? kitchenOf.get(user.id)?.mobile ?? "",
        role: user.role === CHEF_ROLE ? "Chef" : "Customer",
        kitchenName: kitchenOf.get(user.id)?.profile?.kitchenName ?? "",
        kitchenStatus: kitchenOf.get(user.id)?.status ?? "",
        orders: orderOf.get(user.id)?.orders ?? 0,
        lastOrder: orderOf.get(user.id)?.lastOrder ?? "",
        hasApp: hasApp.has(user.id),
    }));
};

export const listNotifications = () => NotificationModel.find({}, { _id: 0, __v: 0, updatedAt: 0 }).sort({ id: -1 }).limit(100).lean();

export const sendNotification = async (adminName: string, input: unknown) => {
    const body = asBody(input);
    const title = requireString(body, "title", 2);
    const message = requireString(body, "body", 2);
    const link = optionalString(body, "link") ?? "";
    const image = optionalString(body, "image") ?? "";
    if (image && (!image.startsWith("https://") || image.length > 500)) throw badRequest("The image link must start with https://", { field: "image" });
    if (title.length > 65 || message.length > 240) throw badRequest("Title can be 65 letters and the message 240", { field: "body" });
    if (link && !LINK_PATTERN.test(link)) throw badRequest("This screen is not known", { field: "link" });
    if (!Array.isArray(body.userIds) || body.userIds.length === 0) throw badRequest("Choose at least one person", { field: "userIds" });
    if (body.userIds.length > MAX_RECIPIENTS) throw badRequest(`Send to at most ${MAX_RECIPIENTS} people at a time`, { field: "userIds" });

    const wanted = { id: { $in: body.userIds.map(Number) } };
    const people = [...(await ChefModel.find(wanted, { _id: 0, id: 1 }).lean()), ...(await CustomerModel.find(wanted, { _id: 0, id: 1 }).lean())];
    const userIds = people.map((person) => person.id);
    if (userIds.length === 0) throw badRequest("None of the chosen people exist", { field: "userIds" });

    const last = await NotificationModel.findOne().sort({ id: -1 }).select({ id: 1 }).lean();
    const id = (last?.id ?? 0) + 1;

    // Everyone gets it in the app. Phones get a push as well when push is set up.
    await UserNotificationModel.insertMany(userIds.map((userId) => ({ notificationId: id, userId, title, body: message, link, image })));
    const devices = await DeviceTokenModel.find({ userId: { $in: userIds } }, { _id: 0, token: 1, userId: 1 }).lean();
    const push = await sendPush(devices.map((device) => device.token), title, message, image, { link, notificationId: String(id) });
    if (push.badTokens.length > 0) await DeviceTokenModel.deleteMany({ token: { $in: push.badTokens } });

    const withApp = new Set(devices.map((device) => device.userId)).size;
    const history = {
        id,
        title,
        body: message,
        link,
        image,
        audience: optionalString(body, "audience") ?? "",
        sentBy: adminName,
        recipients: userIds.length,
        withApp,
        delivered: push.delivered,
        failed: push.failed,
    };
    await NotificationModel.create(history);
    return { ...history, pushOn: pushIsOn };
};

/** Sends an earlier notification again to the same people. It is recorded as a new send. */
export const resendNotification = async (adminName: string, id: number) => {
    const earlier = await NotificationModel.findOne({ id }).lean();
    if (!earlier) throw notFound("Notification not found");
    const userIds = await UserNotificationModel.distinct("userId", { notificationId: id });
    return sendNotification(adminName, {
        title: earlier.title,
        body: earlier.body,
        link: earlier.link,
        image: earlier.image,
        audience: `Resent · ${earlier.audience}`,
        userIds,
    });
};

/** Stores the picture for a notification and returns its https link. */
export const uploadNotificationImage = async (buffer: Buffer | undefined) => {
    if (!buffer) throw badRequest("Choose an image", { field: "image" });
    return { url: await uploadImageBuffer(buffer, "nutriveda/notifications", randomUUID()) };
};
