
import type { Request, Response, NextFunction } from "express";

const USER_ROLES = [
    "CUSTOMER",
    "STORE_MANAGER",
    "ADMIN",
] as const;

type UserRole = (typeof USER_ROLES)[number];

export const authorize = (...allowedRoles: UserRole[]) => {
    return (
        req: Request,
        res: Response,
        next: NextFunction,
    ): void => {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const userRole = req.user.role;

        // Validate role at runtime
        if (
            typeof userRole !== "string" ||
            !USER_ROLES.includes(userRole as UserRole)
        ) {
            res.status(403).json({
                success: false,
                message: "Invalid user role.",
            });
            return;
        }

        if (!allowedRoles.includes(userRole as UserRole)) {
            res.status(403).json({
                success: false,
                message: "Forbidden. You do not have permission.",
            });
            return;
        }

        next();
    };
};
