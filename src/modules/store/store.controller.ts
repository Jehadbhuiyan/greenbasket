
import type { Request, Response } from "express";

import { getDatabase } from "../../config/database.js";

// ============================================
// Get My Store (Store Manager)
// ============================================

export const getMyStore = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        // 1. Get authenticated manager ID
        const managerId = req.user?.id;

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        // 2. Connect to database
        const database = getDatabase();

        // 3. Find only the authenticated manager's store
        const store = await database
            .collection("stores")
            .findOne(
                { managerId },
                {
                    projection: {
                        _id: 1,
                        managerId: 1,
                        storeName: 1,
                        phone: 1,
                        location: 1,
                        status: 1,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                },
            );

        // 4. Handle store not found
        if (!store) {
            res.status(404).json({
                success: false,
                message: "Store not found.",
            });
            return;
        }

        // 5. Return store information
        res.status(200).json({
            success: true,
            message: "Store information retrieved successfully.",
            data: {
                store,
            },
        });
    } catch (error) {
        console.error("Get store error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve store information.",
        });
    }
};
