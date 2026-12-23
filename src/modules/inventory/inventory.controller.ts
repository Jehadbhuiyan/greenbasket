
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";
import {
    inventoryQuerySchema,
    updateStockSchema,
} from "./inventory.validation.js";

// Escape special regex characters from user search input
const escapeRegex = (value: string): string =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Get Inventory Overview
export const getInventoryOverview = async (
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

        const database = getDatabase();

        const result = await database
            .collection("products")
            .aggregate([
                {
                    $match: { managerId },
                },
                {
                    $group: {
                        _id: null,

                        totalProducts: {
                            $sum: 1,
                        },

                        totalStock: {
                            $sum: "$stock",
                        },

                        lowStock: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $gt: ["$stock", 0] },
                                            { $lte: ["$stock", 10] },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },

                        outOfStock: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$stock", 0] },
                                    1,
                                    0,
                                ],
                            },
                        },
                    },
                },
                {
                    $project: {
                        _id: 0,
                        totalProducts: 1,
                        totalStock: 1,
                        lowStock: 1,
                        outOfStock: 1,
                    },
                },
            ])
            .toArray();

        const overview = result[0] ?? {
            totalProducts: 0,
            totalStock: 0,
            lowStock: 0,
            outOfStock: 0,
        };

        res.status(200).json({
            success: true,
            message: "Inventory overview retrieved successfully.",
            data: { overview },
        });
    } catch (error) {
        console.error("Get inventory overview error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve inventory overview.",
        });
    }
};

// Get Inventory Products with Search, Filter and Pagination
export const getInventoryProducts = async (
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

        const validation = inventoryQuerySchema.safeParse(req.query);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid inventory query.",
                errors: validation.error.issues,
            });
            return;
        }

        const { search, status, page, limit } = validation.data;

        const matchStage: Record<string, unknown> = {
            managerId,
        };

        if (search) {
            const searchRegex = new RegExp(escapeRegex(search), "i");

            matchStage.$or = [
                { name: searchRegex },
                { description: searchRegex },
            ];
        }

        if (status === "IN_STOCK") {
            matchStage.stock = { $gt: 10 };
        } else if (status === "LOW_STOCK") {
            matchStage.stock = { $gt: 0, $lte: 10 };
        } else if (status === "OUT_OF_STOCK") {
            matchStage.stock = 0;
        }

        const database = getDatabase();
        const skip = (page - 1) * limit;

        const result = await database
            .collection("products")
            .aggregate([
                {
                    $match: matchStage,
                },
                {
                    $sort: { createdAt: -1 },
                },
                {
                    $facet: {
                        products: [
                            { $skip: skip },
                            { $limit: limit },
                        ],
                        metadata: [
                            { $count: "total" },
                        ],
                    },
                },
            ])
            .toArray();

        const products = result[0]?.products ?? [];
        const total = result[0]?.metadata?.[0]?.total ?? 0;

        res.status(200).json({
            success: true,
            message: "Inventory products retrieved successfully.",
            data: {
                products,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit),
                },
            },
        });
    } catch (error) {
        console.error("Get inventory products error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve inventory products.",
        });
    }
};

// Update Product Stock
export const updateInventoryStock = async (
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

        const productId = req.params.id;

        if (
            typeof productId !== "string" ||
            !/^[0-9a-fA-F]{24}$/.test(productId)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const validation = updateStockSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid stock quantity.",
                errors: validation.error.issues,
            });
            return;
        }

        const { stock } = validation.data;
        const database = getDatabase();

        const result = await database.collection("products").updateOne(
            {
                _id: new ObjectId(productId),
                managerId,
            },
            {
                $set: {
                    stock,
                    updatedAt: new Date(),
                },
            },
        );

        if (result.matchedCount === 0) {
            res.status(404).json({
                success: false,
                message: "Product not found or you do not own this product.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Product stock updated successfully.",
            data: {
                productId,
                stock,
            },
        });
    } catch (error) {
        console.error("Update inventory stock error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update product stock.",
        });
    }
};
