import type { NextFunction, Request, Response } from "express";

/** Lets the request through only when the signed-in user has one of `roles`. */
export function requireRole(...roles: string[]) {
    return (req: Request, res: Response, next: NextFunction) => {
        if (roles.includes(req.user.role)) {
            next();
        } else {
            res.status(403).json({ message: "User is not authorized" });
        }
    };
}
