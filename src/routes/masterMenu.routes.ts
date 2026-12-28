/** The kitchen master menu: read by the apps, edited by admins; and the menu plans each chef builds from it. */
import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireAccess } from "../middleware/permission.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";
import {
    createItem,
    createPackage,
    createSection,
    deleteItem,
    deletePackage,
    deleteSection,
    getMasterMenu,
    updateItem,
    updatePackage,
    updateSection,
} from "../services/masterMenu.service.js";
import { deletePlan, listPlans, savePlan, setPlanActive } from "../services/menuPlan.service.js";
import { parseId } from "../utils/validators.js";

/** GET /api/master-menu: active sections, items and packages for the mobile apps. */
const masterMenuRouter = express.Router();
masterMenuRouter.get("/", async (_req, res) => {
    res.json(await getMasterMenu(true));
});

/** /api/admin/master-menu: everything, including hidden entries, with add, edit and delete. */
const adminMasterMenuRouter = express.Router();
adminMasterMenuRouter.use(authMiddleware, requireAccess("menu"));
adminMasterMenuRouter.get("/", async (_req, res) => {
    res.json(await getMasterMenu(false));
});
adminMasterMenuRouter.post("/sections", async (req, res) => {
    res.status(201).json(await createSection(req.body));
});
adminMasterMenuRouter.put("/sections/:id", async (req, res) => {
    res.json(await updateSection(parseId(req.params.id), req.body));
});
adminMasterMenuRouter.delete("/sections/:id", async (req, res) => {
    await deleteSection(parseId(req.params.id));
    res.status(204).end();
});
adminMasterMenuRouter.post("/items", async (req, res) => {
    res.status(201).json(await createItem(req.body));
});
adminMasterMenuRouter.put("/items/:id", async (req, res) => {
    res.json(await updateItem(parseId(req.params.id), req.body));
});
adminMasterMenuRouter.delete("/items/:id", async (req, res) => {
    await deleteItem(parseId(req.params.id));
    res.status(204).end();
});
adminMasterMenuRouter.post("/packages", async (req, res) => {
    res.status(201).json(await createPackage(req.body));
});
adminMasterMenuRouter.put("/packages/:id", async (req, res) => {
    res.json(await updatePackage(parseId(req.params.id), req.body));
});
adminMasterMenuRouter.delete("/packages/:id", async (req, res) => {
    await deletePackage(parseId(req.params.id));
    res.status(204).end();
});

/** /api/menu-plans: the signed-in chef's own menu plans. */
const menuPlanRouter = express.Router();
menuPlanRouter.use(authMiddleware, requireRole(CHEF_ROLE));
menuPlanRouter.get("/", async (req, res) => {
    res.json(await listPlans(req.user.id));
});
menuPlanRouter.put("/", async (req, res) => {
    res.json(await savePlan(req.user.id, req.body));
});
menuPlanRouter.put("/:key/active", async (req, res) => {
    res.json(await setPlanActive(req.user.id, String(req.params.key), req.body));
});
menuPlanRouter.delete("/:key", async (req, res) => {
    res.json(await deletePlan(req.user.id, String(req.params.key)));
});

export { masterMenuRouter, adminMasterMenuRouter, menuPlanRouter };
