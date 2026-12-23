
import type { Request, Response } from "express";

import {
    getAdminAnalytics,
} from "./admin.analytics.service.js";

// ============================================
// Get Admin Analytics
// ============================================

export const getAdminAnalyticsController = async (
    _req: Request,
    res: Response,
): Promise<void> => {
    try {
        const analytics = await getAdminAnalytics();

        res.status(200).json({
            success: true,
            message: "Admin analytics retrieved successfully.",
            data: analytics,
        });
    } catch (error) {
        console.error("Admin Analytics Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin analytics.",
        });
    }
};
