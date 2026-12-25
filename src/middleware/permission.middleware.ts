import type { NextFunction, Request, Response } from "express";
import { UserModel } from "../models/user.schema.js";
import { getAccess } from "../services/adminAccess.service.js";

/** Lets an admin through only if they may use this area: GET needs view, anything else needs edit. */
export function requireAccess(area: string) {
    return async (req: Request, res: Response, next: NextFunction) => {
        const action = req.method === "GET" ? "view" : "edit";
        const user = await UserModel.findOne({ id: req.user.id }).lean();
        if (user?.role === "Admin" && getAccess(user.permissions).includes(`${area}:${action}`)) {
            next();
        } else {
            res.status(403).json({ message: "You do not have access to this" });
        }
    };
}
