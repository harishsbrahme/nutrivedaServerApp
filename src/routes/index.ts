import express from "express";
import { router as userRouter } from "./user.routes.js";
import { router as FoodCategoryRouter} from "./foodcategory.routes.js"
import { router as KitchenRouter } from "./kitchen.routes.js";
import { router as MenuRouter } from "./menu.routes.js";
import { router as OrderRouter } from "./order.routes.js";
import { router as EarningRouter } from "./earning.routes.js";
import { adminRouter, authRouter, catalogRouter, marketplaceRouter, onboardingRouter } from "./app.routes.js";
import { adminMasterMenuRouter, masterMenuRouter, menuPlanRouter } from "./masterMenu.routes.js";
import { adminAccessRouter } from "./adminAccess.routes.js";
import { redis } from "../config/redis.js";
import { pushIsOn } from "../services/push.service.js";
import { adminNotificationRouter, devicesRouter, inboxRouter } from "./notification.routes.js";
const router = express.Router();

router.use("/api/users",userRouter);
router.use("/api/foodCategories",FoodCategoryRouter)
router.use("/api/kitchens", KitchenRouter);
router.use("/api/menus", MenuRouter);
router.use("/api/orders", OrderRouter);
router.use("/api/earnings", EarningRouter);
router.use("/api/admin/access", adminAccessRouter);
router.use("/api/admin/notifications", adminNotificationRouter);
router.use("/api/devices", devicesRouter);
router.use("/api/notifications", inboxRouter);
router.use("/api/master-menu", masterMenuRouter);
router.use("/api/admin/master-menu", adminMasterMenuRouter);
router.use("/api/menu-plans", menuPlanRouter);
router.use("/api/auth", authRouter);
router.use("/api/catalog", catalogRouter);
router.use("/api/onboarding", onboardingRouter);
router.use("/api/marketplace", marketplaceRouter);
router.use("/api/admin", adminRouter);

router.get("/",(req,res)=>{
    res.send("Hello World");
});

router.get("/health", (req, res) => {
    res.json({ status: "OK", service: "nutrivedaserver", cache: redis?.status ?? "off", push: pushIsOn ? "on" : "off" });
});

export { router };
