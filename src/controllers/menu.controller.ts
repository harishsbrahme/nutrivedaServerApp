import type { Request, Response } from "express";
import { getKitchenForOwner } from "../services/kitchen.service.js";
import {
    deleteMenu as DeleteMenu,
    fillFromLastWeek as FillFromLastWeek,
    getWeekMenu as GetWeekMenu,
    publishMenu as PublishMenu,
    replaceWeekMenu as ReplaceWeekMenu,
    saveMenuSlot as SaveMenuSlot,
} from "../services/menu.service.js";

export async function getWeekMenu(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await GetWeekMenu(kitchen, req.query.weekStart));
}

export async function saveMenuSlot(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await SaveMenuSlot(kitchen, req.body));
}

export async function deleteMenu(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await DeleteMenu(kitchen, req.body));
}

export async function replaceWeekMenu(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await ReplaceWeekMenu(kitchen, req.body));
}

export async function fillFromLastWeek(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await FillFromLastWeek(kitchen, req.body));
}

export async function publishMenu(req: Request, res: Response) {
    const kitchen = await getKitchenForOwner(req.user.id);
    res.status(200).json(await PublishMenu(kitchen, req.body));
}
