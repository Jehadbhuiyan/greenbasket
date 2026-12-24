
import type { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";

import { auth } from "../config/auth.js";
import { getDatabase } from "../config/database.js";

// Better Auth session types
type AuthSession = NonNullable<
    Awaited<ReturnType<typeof auth.api.getSession>>
>;

declare global {
    namespace Express {
        interface Request {
            user?: AuthSession["user"];
            authSession?: AuthSession["session"];
        }
    }
}

// ============================================
// Authentication Middleware
// ============================================

export const authenticate = async (
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        // 1. Get current session
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        // 2. Check authentication
        if (!session) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        // 3. Check user account status
        const database = getDatabase();

        const user = await database.collection("user").findOne(
            {
                _id: new (await import("mongodb")).ObjectId(
                    session.user.id,
                ),
            },
            {
                projection: {
                    status: 1,
                },
            },
        );

        // Existing users without status are treated as ACTIVE
        if (user?.status === "BLOCKED") {
            res.status(403).json({
                success: false,
                message: "Your account has been blocked. Please contact the administrator.",
            });
            return;
        }

        if (!user) {
            res.status(401).json({
                success: false,
                message: "User account not found.",
            });
            return;
        }

        // 4. Attach user and session
        req.user = session.user;
        req.authSession = session.session;

        // 5. Continue
        next();
    } catch (error) {
        console.error("Authentication error:", error);

        res.status(500).json({
            success: false,
            message: "Authentication failed",
        });
    }
};



/**
 * Role-Based Authorization Middleware
 */

export const authorize = (...allowedRoles: string[]) => {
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

        if (!allowedRoles.includes(req.user.role)) {
            res.status(403).json({
                success: false,
                message: "Forbidden. You do not have permission to access this resource.",
            });
            return;
        }

        next();
    };
};
