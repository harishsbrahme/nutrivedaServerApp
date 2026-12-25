import express from "express";
import {
    deleteKitchen,
    getAllKitchens,
    getMyKitchen,
    registerKitchen,
    saveMealPlans,
    setLeave,
    setPause,
    updateKitchenMobile,
    updateKitchenStatus,
    updateMyKitchen,
    uploadCertificate,
} from "../controllers/kitchen.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireAccess } from "../middleware/permission.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { uploadImage } from "../middleware/upload.middleware.js";
import { CHEF_ROLE } from "../models/kitchen.model.js";

const router = express.Router();
const chefOnly = [authMiddleware, requireRole(CHEF_ROLE)];

router.post("/registerKitchen", registerKitchen);
router.get("/getMyKitchen", ...chefOnly, getMyKitchen);
router.put("/updateMyKitchen", ...chefOnly, updateMyKitchen);
router.post("/uploadCertificate", ...chefOnly, uploadImage("certificate"), uploadCertificate);
router.post("/setLeave", ...chefOnly, setLeave);
router.put("/setPause", ...chefOnly, setPause);
router.put("/saveMealPlans", ...chefOnly, saveMealPlans);
router.get("/getAllKitchens", authMiddleware, requireAccess("kitchens"), getAllKitchens);
router.put("/updateKitchenStatus/:id", authMiddleware, requireAccess("kitchens"), updateKitchenStatus);
router.put("/updateKitchenMobile/:id", authMiddleware, requireAccess("kitchens"), updateKitchenMobile);
router.delete("/deleteKitchen/:id", authMiddleware, requireAccess("kitchens"), deleteKitchen);
export { router };
