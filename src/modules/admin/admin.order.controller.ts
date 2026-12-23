
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import {
    getAdminOrders,
    getAdminOrderById,
} from "./admin.order.service.js";

import type { OrderStatus } from "../order/order.interface.js";

// ============================================
// Get All Admin Orders
// ============================================


export const getAdminOrdersController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const page = Math.max(
            1,
            Number(req.query.page) || 1,
        );

        const limit = Math.min(
            100,
            Math.max(1, Number(req.query.limit) || 10),
        );

        const search =
            typeof req.query.search === "string"
                ? req.query.search
                : undefined;

        const status =
            typeof req.query.status === "string"
                ? req.query.status.toUpperCase()
                : undefined;

        // Only true enables all order statuses.
        const includeAllStatuses =
            req.query.includeAllStatuses === "true";

        const allowedStatuses: OrderStatus[] = [
            "PENDING",
            "PROCESSING",
            "SHIPPED",
        ];

        if (
            status &&
            !allowedStatuses.includes(status as OrderStatus)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid order status filter.",
            });
            return;
        }

        const result = await getAdminOrders({
            page,
            limit,
            ...(search !== undefined ? { search } : {}),
            ...(status !== undefined
                ? { status: status as OrderStatus }
                : {}),
            ...(includeAllStatuses
                ? { includeAllStatuses: true }
                : {}),
        });

        res.status(200).json({
            success: true,
            message: "Admin orders retrieved successfully.",
            data: result,
        });
    } catch (error) {
        console.error("Get Admin Orders Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin orders.",
        });
    }
};


// ============================================
// Get Admin Order Details
// ============================================

export const getAdminOrderByIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const orderId = req.params.orderId;

        if (
            typeof orderId !== "string" ||
            !ObjectId.isValid(orderId)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid order ID.",
            });
            return;
        }

        const order = await getAdminOrderById(
            new ObjectId(orderId),
        );

        if (!order) {
            res.status(404).json({
                success: false,
                message: "Order not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Order details retrieved successfully.",
            data: order,
        });
    } catch (error) {
        console.error("Get Admin Order Details Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve order details.",
        });
    }
};
