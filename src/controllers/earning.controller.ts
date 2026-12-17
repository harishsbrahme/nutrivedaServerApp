import type { Request, Response } from "express";
import { getKitchenForOwner } from "../services/kitchen.service.js";
import { getEarningSummary as GetEarningSummary, reportIssue as ReportIssue } from "../services/earning.service.js";

export async function getEarningSummary(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await GetEarningSummary(kitchen, req.query.month));
}

export async function reportIssue(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(201).json(await ReportIssue(kitchen, req.body));
}
