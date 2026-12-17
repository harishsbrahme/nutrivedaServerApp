import express from "express";
import { getEarningSummary, reportIssue } from "../controllers/earning.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";

const router = express.Router();
router.use(authMiddleware, requireRole(CHEF_ROLE));

router.get("/getEarningSummary", getEarningSummary);
router.post("/reportIssue", reportIssue);
export { router };
