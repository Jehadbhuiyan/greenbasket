
import type { Request, Response } from "express";

import {
    getAdminStores,
    getAdminStoreById,
} from "./admin.store.service.js";

import {
    adminStoreQuerySchema,
} from "./admin.validation.js";

// ============================================
// Get All Admin Stores
// ============================================

export const getAdminStoresController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = adminStoreQuerySchema.safeParse(req.query);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid store query parameters",
                errors: validation.error.issues,
            });
            return;
        }

        const result = await getAdminStores(validation.data);

        res.status(200).json({
            success: true,
            message: "Stores retrieved successfully",
            data: result,
        });
    } catch (error) {
        console.error("Admin Stores Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve stores",
        });
    }
};

// ============================================
// Get Single Admin Store Details
// ============================================

export const getAdminStoreByIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const rawStoreId = req.params.storeId;

        if (
            typeof rawStoreId !== "string" ||
            !rawStoreId.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid store ID",
            });
            return;
        }

        const store = await getAdminStoreById(rawStoreId);

        if (!store) {
            res.status(404).json({
                success: false,
                message: "Store not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Store details retrieved successfully",
            data: { store },
        });
    } catch (error) {
        console.error("Admin Store Details Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve store details",
        });
    }
};
