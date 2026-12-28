/** Routes used by the onboarding flow, the customer app and the admin dashboard. */
import express, { type Response } from "express";
import { REFRESH_COOKIE_OPTIONS } from "../controllers/auth-cookie.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizationMiddleware } from "../middleware/authorization.middleware.js";
import { requireAccess } from "../middleware/permission.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { uploadImage } from "../middleware/upload.middleware.js";
import { CHEF_ROLE, CUSTOMER_ROLE } from "../models/kitchen.model.js";
import { loginWithMobile, register } from "../services/account.service.js";
import { getMyEmail, sendEmailOtp, sendMyEmailOtp, verifyEmailOtp, verifyMyEmailOtp } from "../services/emailVerify.service.js";
import { createDish, createLottie, deleteDish, deleteLottie, deleteUser, getSummary, listActiveLotties, listDishes, listLotties, listOrders, listUsers, updateDish, updateLottie } from "../services/admin.service.js";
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
authRouter.post("/email/send-otp", async (req, res) => {
    res.json(await sendEmailOtp(req.body));
});
authRouter.post("/email/verify-otp", async (req, res) => {
    res.json(await verifyEmailOtp(req.body));
});
authRouter.get("/email/me", authMiddleware, async (req, res) => {
    res.json(await getMyEmail(req.user));
});
authRouter.post("/email/me/send-otp", authMiddleware, async (req, res) => {
    res.json(await sendMyEmailOtp(req.user, req.body));
});
authRouter.post("/email/me/verify-otp", authMiddleware, async (req, res) => {
    res.json(await verifyMyEmailOtp(req.user, req.body));
});
authRouter.post("/login", async (req, res) => sendSession(res, await loginWithMobile(req.body), 200));

const catalogRouter = express.Router();
catalogRouter.get("/", async (_req, res) => {
    res.json(await getCatalog());
});
catalogRouter.put("/", authMiddleware, requireAccess("settings"), async (req, res) => {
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
onboardingRouter.post("/go-live", async (req, res) => {
    res.json(await onboarding.goLive(req.user.id));
});
onboardingRouter.post("/submit", async (req, res) => {
    res.json(await onboarding.submitApplication(req.user.id));
});

const marketplaceRouter = express.Router();
const customerOnly = [authMiddleware, requireRole(CUSTOMER_ROLE)];
marketplaceRouter.get("/lotties", async (_req, res) => {
    res.json(await listActiveLotties());
});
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
adminRouter.get("/summary", authMiddleware, requireAccess("dashboard"), async (_req, res) => {
    res.json(await getSummary());
});

adminRouter.use(authMiddleware, authorizationMiddleware);
adminRouter.get("/orders", requireAccess("orders"), async (req, res) => {
    res.json(await listOrders(req.query));
});
adminRouter.get("/users", requireAccess("users"), async (_req, res) => {
    res.json(await listUsers());
});
adminRouter.delete("/users/:id", requireAccess("users"), async (req, res) => {
    await deleteUser(parseId(req.params.id));
    res.status(204).end();
});
adminRouter.get("/dishes", requireAccess("menu"), async (_req, res) => {
    res.json(await listDishes());
});
adminRouter.post("/dishes", requireAccess("menu"), async (req, res) => {
    res.status(201).json(await createDish(req.body));
});
adminRouter.put("/dishes/:id", requireAccess("menu"), async (req, res) => {
    res.json(await updateDish(parseId(req.params.id), req.body));
});
adminRouter.get("/lotties", requireAccess("animations"), async (_req, res) => {
    res.json(await listLotties());
});
adminRouter.post("/lotties", requireAccess("animations"), async (req, res) => {
    res.status(201).json(await createLottie(req.body));
});
adminRouter.put("/lotties/:id", requireAccess("animations"), async (req, res) => {
    res.json(await updateLottie(parseId(req.params.id), req.body));
});
adminRouter.delete("/lotties/:id", requireAccess("animations"), async (req, res) => {
    await deleteLottie(parseId(req.params.id));
    res.status(204).end();
});
adminRouter.delete("/dishes/:id", requireAccess("menu"), async (req, res) => {
    await deleteDish(parseId(req.params.id));
    res.status(204).end();
});

export { authRouter, catalogRouter, onboardingRouter, marketplaceRouter, adminRouter };
