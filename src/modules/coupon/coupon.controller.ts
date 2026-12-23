
import type { Request, Response } from "express";

import {
    createCouponSchema,
    updateCouponSchema,
    validateCouponSchema,
} from "./coupon.validation.js";

import {
    createCoupon,
    getMyCoupons,
    getCouponById,
    updateCoupon,
    deleteCoupon,
    getAvailableCoupons,
    validateCoupon,
} from "./coupon.service.js";

// Get authenticated manager ID
const getManagerId = (req: Request): string => {
    if (!req.user?.id) {
        throw new Error("Unauthorized");
    }

    return req.user.id;
};

// Validate Coupon ID
const getCouponId = (req: Request): string | null => {
    const id = req.params.id;

    if (!id || typeof id !== "string") {
        return null;
    }

    return id;
};

// Get Available Coupons (Public - Shop Page)
export const getAvailableCouponsController = async (
    _req: Request,
    res: Response,
) => {
    try {
        const coupons = await getAvailableCoupons();

        res.status(200).json({
            success: true,
            message: "Available coupons retrieved successfully",
            data: coupons,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to retrieve available coupons";

        res.status(500).json({
            success: false,
            message,
        });
    }
};

// Create Coupon
export const createCouponController = async (
    req: Request,
    res: Response,
) => {
    try {
        const managerId = getManagerId(req);

        const validation = createCouponSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten(),
            });
            return;
        }

        const coupon = await createCoupon(managerId, validation.data);

        res.status(201).json({
            success: true,
            message: "Coupon created successfully",
            data: coupon,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to create coupon";

        res.status(message === "Unauthorized" ? 401 : 400).json({
            success: false,
            message,
        });
    }
};

// Get Manager's Coupons
export const getMyCouponsController = async (
    req: Request,
    res: Response,
) => {
    try {
        const managerId = getManagerId(req);

        const page = Math.max(1, Number(req.query.page) || 1);

        const limit = Math.min(
            100,
            Math.max(1, Number(req.query.limit) || 10),
        );

        const result = await getMyCoupons(managerId, page, limit);

        res.status(200).json({
            success: true,
            message: "Coupons retrieved successfully",
            data: result.coupons,
            pagination: result.pagination,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to retrieve coupons";

        res.status(message === "Unauthorized" ? 401 : 400).json({
            success: false,
            message,
        });
    }
};

// Get Single Coupon
export const getCouponByIdController = async (
    req: Request,
    res: Response,
) => {
    try {
        const managerId = getManagerId(req);
        const id = getCouponId(req);

        if (!id) {
            res.status(400).json({
                success: false,
                message: "Invalid coupon ID",
            });
            return;
        }

        const coupon = await getCouponById(id, managerId);

        if (!coupon) {
            res.status(404).json({
                success: false,
                message: "Coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Coupon retrieved successfully",
            data: coupon,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to retrieve coupon";

        res.status(message === "Unauthorized" ? 401 : 400).json({
            success: false,
            message,
        });
    }
};

// Update Coupon
export const updateCouponController = async (
    req: Request,
    res: Response,
) => {
    try {

        console.log("========== VALIDATE COUPON API HIT ==========");
        console.log("REQUEST BODY:", req.body);
        console.log("USER:", req.user?.id);
        const managerId = getManagerId(req);
        const id = getCouponId(req);

        if (!id) {
            res.status(400).json({
                success: false,
                message: "Invalid coupon ID",
            });
            return;
        }

        const validation = updateCouponSchema.safeParse(req.body);

        if (!validation.success) {
            console.log(
                "COUPON VALIDATION ERROR:",
                validation.error.flatten(),
            );

            console.log(
                "COUPON REQUEST BODY:",
                req.body,
            );

            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten(),
            });
            return;
        }

        const coupon = await updateCoupon(
            id,
            managerId,
            validation.data,
        );

        if (!coupon) {
            res.status(404).json({
                success: false,
                message: "Coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Coupon updated successfully",
            data: coupon,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to update coupon";

        res.status(message === "Unauthorized" ? 401 : 400).json({
            success: false,
            message,
        });
    }
};

// Delete Coupon
export const deleteCouponController = async (
    req: Request,
    res: Response,
) => {
    try {
        const managerId = getManagerId(req);
        const id = getCouponId(req);

        if (!id) {
            res.status(400).json({
                success: false,
                message: "Invalid coupon ID",
            });
            return;
        }

        const deleted = await deleteCoupon(id, managerId);

        if (!deleted) {
            res.status(404).json({
                success: false,
                message: "Coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Coupon deleted successfully",
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to delete coupon";

        res.status(message === "Unauthorized" ? 401 : 400).json({
            success: false,
            message,
        });
    }
};


// Validate Coupon for Customer Checkout

// Validate Coupon for Customer Checkout
export const validateCouponController = async (
    req: Request,
    res: Response,
) => {
    try {
        // Customer authentication
        if (!req.user?.id) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const validation = validateCouponSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten(),
            });
            return;
        }

        // Validate coupon using submitted products.
        const result = await validateCoupon(validation.data);

        res.status(200).json({
            success: true,
            message: "Coupon applied successfully",
            data: result,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to validate coupon";

        res.status(400).json({
            success: false,
            message,
        });
    }
};
