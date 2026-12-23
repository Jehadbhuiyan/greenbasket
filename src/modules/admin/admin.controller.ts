
import type { Request, Response } from "express";

import {
    getAdminDashboardStats,
    getAdminUsers,
    updateAdminUserStatus,
} from "./admin.service.js";

import {
    adminUserQuerySchema,
    updateAdminUserStatusSchema,
} from "./admin.validation.js";

// ============================================
// Get Admin Dashboard Statistics
// ============================================

export const getAdminDashboardStatsController = async (
    _req: Request,
    res: Response,
): Promise<void> => {
    try {
        const stats = await getAdminDashboardStats();

        res.status(200).json({
            success: true,
            message: "Admin dashboard statistics retrieved successfully",
            data: stats,
        });
    } catch (error) {
        console.error("Admin Dashboard Stats Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin dashboard statistics",
        });
    }
};

// ============================================
// Get All Admin Managed Users
// ============================================

export const getAdminUsersController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = adminUserQuerySchema.safeParse(req.query);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid user query parameters",
                errors: validation.error.issues,
            });
            return;
        }

        const result = await getAdminUsers(validation.data);

        res.status(200).json({
            success: true,
            message: "Users retrieved successfully",
            data: result,
        });
    } catch (error) {
        console.error("Admin Users Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve users",
        });
    }
};



// ============================================
// Update User Status (Block / Unblock)
// ============================================

export const updateAdminUserStatusController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const rawUserId = req.params.userId;

        // Validate user ID
        if (typeof rawUserId !== "string" || !rawUserId.trim()) {
            res.status(400).json({
                success: false,
                message: "Invalid user ID",
            });
            return;
        }

        // Explicitly assign string type
        const userId: string = rawUserId;

        const validation = updateAdminUserStatusSchema.safeParse(
            req.body,
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid user status",
                errors: validation.error.issues,
            });
            return;
        }

        // Prevent Admin from changing own status
        if (req.user?.id === userId) {
            res.status(403).json({
                success: false,
                message: "You cannot change your own status",
            });
            return;
        }

        const updatedUser = await updateAdminUserStatus(
            userId,
            validation.data.status,
        );

        if (!updatedUser) {
            res.status(404).json({
                success: false,
                message: "User not found or cannot be updated",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: `User ${validation.data.status === "BLOCKED" ? "blocked" : "activated"} successfully`,
            data: updatedUser,
        });
    } catch (error) {
        console.error("Admin Update User Status Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update user status",
        });
    }
};
