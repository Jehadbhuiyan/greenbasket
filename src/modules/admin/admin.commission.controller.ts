
import type { Request, Response } from "express";

import { adminCommissionQuerySchema } from "./admin.commission.validation.js";

import {
    getAdminCommissionSummary,
    getAdminStoreCommissionBreakdown,
    getAdminOrderCommissionHistory,
    getAdminMonthlyCommissionHistory,
} from "./admin.commission.service.js";

export const getAdminCommissionController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        // Validate query parameters
        const query = adminCommissionQuerySchema.parse(req.query);

        // Fetch all commission data concurrently
        const [
            summary,
            monthlyHistory,
            storeBreakdown,
            orderHistory,
        ] = await Promise.all([
            getAdminCommissionSummary(),
            getAdminMonthlyCommissionHistory(),
            getAdminStoreCommissionBreakdown(),
            getAdminOrderCommissionHistory(query),
        ]);

        res.status(200).json({
            success: true,
            message: "Admin commission data retrieved successfully.",
            data: {
                summary,
                monthlyHistory,
                storeBreakdown,
                orderHistory,
            },
        });
    } catch (error) {
        console.error("Get admin commission error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin commission data.",
        });
    }
};
