
import type { Request, Response } from "express";

import { getManagerSalesAnalytics } from "./manager.service.js";

// ============================================
// Get Manager Sales Analytics
// ============================================

export const getManagerSalesAnalyticsController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const managerId = req.user?.id;

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const analytics = await getManagerSalesAnalytics(managerId);

        res.status(200).json({
            success: true,
            message: "Manager sales analytics retrieved successfully.",
            data: analytics,
        });
    } catch (error) {
        console.error("Manager sales analytics error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve manager sales analytics.",
        });
    }
};
