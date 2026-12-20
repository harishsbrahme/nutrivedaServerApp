/** Routes used by the onboarding flow, the customer app and the admin dashboard. */
import express, { type Response } from "express";
import { REFRESH_COOKIE_OPTIONS } from "../controllers/auth-cookie.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizationMiddleware } from "../middleware/authorization.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { uploadImage } from "../middleware/upload.middleware.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { loginWithMobile, register } from "../services/account.service.js";
import { getSummary } from "../services/admin.service.js";
import { getCatalog, saveCatalog } from "../services/catalog.service.js";
import { cancelOrder, getKitchenDetail, getMyOrders, listKitchens, placeOrder } from "../services/marketplace.service.js";
import * as onboarding from "../services/onboarding.service.js";
import { parseId } from "../utils/validators.js";

const sendSession = (res: Response, session: { refreshToken: string }, status: number) => {
    res.cookie("refreshToken", session.refreshToken, REFRESH_COOKIE_OPTIONS);
    res.status(status).json(session);
};

const authRouter = express.Router();
authRouter.post("/register", async (req, res) => sendSession(res, await register(req.body), 201));
authRouter.post("/login", async (req, res) => sendSession(res, await loginWithMobile(req.body), 200));

const catalogRouter = express.Router();
catalogRouter.get("/", async (_req, res) => {
    res.json(await getCatalog());
});
catalogRouter.put("/", authMiddleware, authorizationMiddleware, async (req, res) => {
    res.json(await saveCatalog(req.body));
});

const onboardingRouter = express.Router();
onboardingRouter.use(authMiddleware, requireRole(CHEF_ROLE));
onboardingRouter.get("/", async (req, res) => {
    res.json(await onboarding.getApplication(req.user.id));
});
onboardingRouter.put("/personal", async (req, res) => {
    res.json(await onboarding.savePersonal(req.user.id, req.body));
});
onboardingRouter.post("/document/:slot", uploadImage("photo"), async (req, res) => {
    res.json(await onboarding.saveDocument(req.user.id, String(req.params.slot), req.file?.buffer));
});
onboardingRouter.put("/kitchen", async (req, res) => {
    res.json(await onboarding.saveKitchenProfile(req.user.id, req.body));
});
onboardingRouter.put("/speciality", async (req, res) => {
    res.json(await onboarding.saveSpeciality(req.user.id, req.body));
});
onboardingRouter.put("/payment", async (req, res) => {
    res.json(await onboarding.savePayment(req.user.id, req.body));
});
onboardingRouter.post("/submit", async (req, res) => {
    res.json(await onboarding.submitApplication(req.user.id));
});

const marketplaceRouter = express.Router();
const customerOnly = [authMiddleware, requireRole(CUSTOMER_ROLE)];
marketplaceRouter.get("/kitchens", async (req, res) => {
    res.json(await listKitchens(req.query));
});
marketplaceRouter.get("/kitchens/:id", async (req, res) => {
    res.json(await getKitchenDetail(parseId(req.params.id)));
});
marketplaceRouter.get("/orders", ...customerOnly, async (req, res) => {
    res.json(await getMyOrders(req.user.id));
});
marketplaceRouter.post("/orders", ...customerOnly, async (req, res) => {
    res.status(201).json(await placeOrder(req.user.id, req.body));
});
marketplaceRouter.put("/orders/:id/cancel", ...customerOnly, async (req, res) => {
    res.json(await cancelOrder(req.user.id, parseId(req.params.id)));
});

const adminRouter = express.Router();
adminRouter.get("/summary", authMiddleware, authorizationMiddleware, async (_req, res) => {
    res.json(await getSummary());
});

export { authRouter, catalogRouter, onboardingRouter, marketplaceRouter, adminRouter };
