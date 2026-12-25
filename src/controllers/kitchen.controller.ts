import type { Request, Response } from "express";
import {
    deleteKitchen as DeleteKitchen,
    getAllKitchens as GetAllKitchens,
    getKitchenForOwner as GetKitchenForOwner,
    registerKitchen as RegisterKitchen,
    saveCertificatePhoto as SaveCertificatePhoto,
    saveMealPlans as SaveMealPlans,
    setPause as SetPause,
    setLeave as SetLeave,
    updateKitchenMobile as UpdateKitchenMobile,
    updateKitchenStatus as UpdateKitchenStatus,
    updateMyKitchen as UpdateMyKitchen,
} from "../services/kitchen.service.js";
import { uploadImageBuffer } from "../services/cloudinary.service.js";
import { parseId }from "../utils/validators.js";
import { REFRESH_COOKIE_OPTIONS } from "./auth-cookie.js";

export async function registerKitchen(req: Request, res: Response) {
    const result = await RegisterKitchen(req.body);
    res.cookie("refreshToken", result.refreshToken, REFRESH_COOKIE_OPTIONS);
    res.status(201).json(result);
}

export async function getMyKitchen(req: Request, res: Response) {
    res.status(200).json(await GetKitchenForOwner(req.user.id));
}

export async function updateMyKitchen(req: Request, res: Response) {
    res.status(200).json(await UpdateMyKitchen(req.user.id, req.body));
}

export async function uploadCertificate(req: Request, res: Response) {
    const url = req.file
        ? await uploadImageBuffer(req.file.buffer, "nutriveda/certificates", `${req.user.id}-${Date.now()}`)
        : undefined;
    res.status(200).json(await SaveCertificatePhoto(req.user.id, url));
}

export async function setLeave(req: Request, res: Response) {
    res.status(200).json(await SetLeave(req.user.id, req.body));
}

export async function getAllKitchens(req: Request, res: Response) {
    res.status(200).json(await GetAllKitchens(req.query.status));
}

export async function updateKitchenStatus(req: Request, res: Response) {
    res.status(200).json(await UpdateKitchenStatus(parseId(req.params.id), req.body));
}

export async function setPause(req: Request, res: Response) {
    res.status(200).json(await SetPause(req.user.id, req.body));
}

export async function saveMealPlans(req: Request, res: Response) {
    res.status(200).json(await SaveMealPlans(req.user.id, req.body));
}

export async function deleteKitchen(req: Request, res: Response) {
    await DeleteKitchen(parseId(req.params.id));
    res.status(204).end();
}

export async function updateKitchenMobile(req: Request, res: Response) {
    res.status(200).json(await UpdateKitchenMobile(parseId(req.params.id), req.body));
}
