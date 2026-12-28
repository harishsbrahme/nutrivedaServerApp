import type { Request, Response } from "express";
import { getKitchenForOwner } from "../services/kitchen.service.js";
import { getDaySummary as GetDaySummary, setDelivered as SetDelivered, setStatus as SetStatus } from "../services/order.service.js";
import { parseId } from "../utils/validators.js";

export async function getTodayOrders(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await GetDaySummary(kitchen, req.query.date, req.query.meal));
}

export async function markDelivered(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await SetDelivered(kitchen, parseId(req.params.id), req.body));
}

export async function setOrderStatus(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await SetStatus(kitchen, parseId(req.params.id), req.body));
}
