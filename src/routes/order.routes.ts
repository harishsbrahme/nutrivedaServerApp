import express from "express";
import { getTodayOrders, markDelivered, setOrderStatus } from "../controllers/order.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";

const router = express.Router();
router.use(authMiddleware, requireRole(CHEF_ROLE));

router.get("/getTodayOrders", getTodayOrders);
router.put("/markDelivered/:id", markDelivered);
router.put("/setStatus/:id", setOrderStatus);
export { router };
