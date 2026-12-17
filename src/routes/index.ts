import express from "express";
import { router as userRouter } from "./user.routes.js";
import { router as FoodCategoryRouter} from "./foodcategory.routes.js"
import { router as KitchenRouter } from "./kitchen.routes.js";
import { router as MenuRouter } from "./menu.routes.js";
import { router as OrderRouter } from "./order.routes.js";
import { router as EarningRouter } from "./earning.routes.js";
const router = express.Router();

router.use("/api/users",userRouter);
router.use("/api/foodCategories",FoodCategoryRouter)
router.use("/api/kitchens", KitchenRouter);
router.use("/api/menus", MenuRouter);
router.use("/api/orders", OrderRouter);
router.use("/api/earnings", EarningRouter);

router.get("/",(req,res)=>{
    res.send("Hello World");
});

router.get("/health", (req, res) => {
    res.json({ status: "OK", service: "nutrivedaserver" });
});

export { router };
