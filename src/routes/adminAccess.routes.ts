import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizationMiddleware } from "../middleware/authorization.middleware.js";
import { requireAccess } from "../middleware/permission.middleware.js";
import { createAdmin, getMyAccess, listAdmins, removeAdmin, updateAccess } from "../services/adminAccess.service.js";
import { parseId } from "../utils/validators.js";

const adminAccessRouter = express.Router();

adminAccessRouter.get("/me", authMiddleware, authorizationMiddleware, async (req, res) => {
    res.json(await getMyAccess(req.user.id));
});

adminAccessRouter.use(authMiddleware, requireAccess("admins"));
adminAccessRouter.get("/", async (_req, res) => {
    res.json(await listAdmins());
});
adminAccessRouter.post("/", async (req, res) => {
    res.status(201).json(await createAdmin(req.body));
});
adminAccessRouter.put("/:id", async (req, res) => {
    res.json(await updateAccess(parseId(req.params.id), req.user.id, req.body));
});
adminAccessRouter.delete("/:id", async (req, res) => {
    await removeAdmin(parseId(req.params.id), req.user.id);
    res.status(204).end();
});

export { adminAccessRouter };
