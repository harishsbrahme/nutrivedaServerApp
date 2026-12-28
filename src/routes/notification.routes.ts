import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireAccess } from "../middleware/permission.middleware.js";
import { uploadImage } from "../middleware/upload.middleware.js";
import {
    clearNotifications,
    deleteNotification,
    getMyNotifications,
    listNotifications,
    listRecipients,
    markAllRead,
    markRead,
    registerDevice,
    removeDevice,
    resendNotification,
    sendNotification,
    uploadNotificationImage,
} from "../services/notification.service.js";
import { parseId } from "../utils/validators.js";

/** /api/devices: a signed-in phone tells the server it can receive push messages. */
const devicesRouter = express.Router();
devicesRouter.use(authMiddleware);
devicesRouter.post("/", async (req, res) => {
    await registerDevice(req.user.id, req.body);
    res.status(204).end();
});
devicesRouter.delete("/", async (req, res) => {
    await removeDevice(req.body);
    res.status(204).end();
});

/** /api/notifications: the signed-in person's own list. */
const inboxRouter = express.Router();
inboxRouter.use(authMiddleware);
inboxRouter.get("/", async (req, res) => {
    res.json(await getMyNotifications(req.user.id));
});
inboxRouter.put("/read-all", async (req, res) => {
    await markAllRead(req.user.id);
    res.status(204).end();
});
inboxRouter.delete("/", async (req, res) => {
    await clearNotifications(req.user.id);
    res.status(204).end();
});
inboxRouter.delete("/:id", async (req, res) => {
    await deleteNotification(req.user.id, String(req.params.id));
    res.status(204).end();
});
inboxRouter.put("/:id/read", async (req, res) => {
    await markRead(req.user.id, String(req.params.id));
    res.status(204).end();
});

/** /api/admin/notifications: what the web admin sees and sends. */
const adminNotificationRouter = express.Router();
adminNotificationRouter.use(authMiddleware, requireAccess("notifications"));
adminNotificationRouter.get("/", async (_req, res) => {
    res.json(await listNotifications());
});
adminNotificationRouter.get("/recipients", async (_req, res) => {
    res.json(await listRecipients());
});
adminNotificationRouter.post("/", async (req, res) => {
    res.status(201).json(await sendNotification(req.user.name, req.body));
});
adminNotificationRouter.post("/image", uploadImage("image"), async (req, res) => {
    res.json(await uploadNotificationImage(req.file?.buffer));
});
adminNotificationRouter.post("/:id/resend", async (req, res) => {
    res.status(201).json(await resendNotification(req.user.name, parseId(req.params.id)));
});

export { devicesRouter, inboxRouter, adminNotificationRouter };
