import express from "express";
import {
    deleteMenu,
    fillFromLastWeek,
    getWeekMenu,
    publishMenu,
    replaceWeekMenu,
    saveMenuSlot,
} from "../controllers/menu.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";

const router = express.Router();
router.use(authMiddleware, requireRole(CHEF_ROLE));

router.get("/getWeekMenu", getWeekMenu);
router.put("/saveMenuSlot", saveMenuSlot);
router.put("/replaceWeekMenu", replaceWeekMenu);
router.post("/deleteMenu", deleteMenu);
router.post("/fillFromLastWeek", fillFromLastWeek);
router.post("/publishMenu", publishMenu);
export { router };
