
import type { Request, Response } from "express";

import {
    createCouponSchema,
    updateCouponSchema,
} from "../coupon/coupon.validation.js";

import {
    createAdminCoupon,
    getAdminCoupons,
    getAdminCouponById,
    updateAdminCoupon,
    deleteAdminCoupon,
} from "./admin.coupon.service.js";

// ============================================
// Create Admin Coupon
// ============================================

export const createAdminCouponController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = createCouponSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid coupon information",
                errors: validation.error.issues,
            });
            return;
        }

        const coupon = await createAdminCoupon(validation.data);

        res.status(201).json({
            success: true,
            message: "Global coupon created successfully",
            data: coupon,
        });
    } catch (error) {
        console.error("Create admin coupon error:", error);

        res.status(400).json({
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to create coupon",
        });
    }
};

// ============================================
// Get All Admin Coupons
// ============================================

export const getAdminCouponsController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;

        const search =
            typeof req.query.search === "string"
                ? req.query.search
                : "";

        const status =
            req.query.status === "ACTIVE" ||
                req.query.status === "INACTIVE"
                ? req.query.status
                : undefined;

        const result = await getAdminCoupons(
            page,
            limit,
            search,
            status,
        );

        res.status(200).json({
            success: true,
            message: "Admin coupons retrieved successfully",
            data: result,
        });
    } catch (error) {
        console.error("Get admin coupons error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin coupons",
        });
    }
};

// ============================================
// Get Single Admin Coupon
// ============================================

export const getAdminCouponByIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const id = req.params.id;

        if (typeof id !== "string") {
            res.status(400).json({
                success: false,
                message: "Coupon ID is required",
            });
            return;
        }

        const coupon = await getAdminCouponById(id);

        if (!coupon) {
            res.status(404).json({
                success: false,
                message: "Admin coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Admin coupon retrieved successfully",
            data: coupon,
        });
    } catch (error) {
        console.error("Get admin coupon error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve admin coupon",
        });
    }
};

// ============================================
// Update Admin Coupon
// ============================================

export const updateAdminCouponController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const id = req.params.id;

        if (typeof id !== "string") {
            res.status(400).json({
                success: false,
                message: "Coupon ID is required",
            });
            return;
        }

        const validation = updateCouponSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid coupon update information",
                errors: validation.error.issues,
            });
            return;
        }

        const coupon = await updateAdminCoupon(
            id,
            validation.data,
        );

        if (!coupon) {
            res.status(404).json({
                success: false,
                message: "Admin coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Admin coupon updated successfully",
            data: coupon,
        });
    } catch (error) {
        console.error("Update admin coupon error:", error);

        res.status(400).json({
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to update admin coupon",
        });
    }
};

// ============================================
// Delete Admin Coupon
// ============================================

export const deleteAdminCouponController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const id = req.params.id;

        if (typeof id !== "string") {
            res.status(400).json({
                success: false,
                message: "Coupon ID is required",
            });
            return;
        }

        const deleted = await deleteAdminCoupon(id);

        if (!deleted) {
            res.status(404).json({
                success: false,
                message: "Admin coupon not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Admin coupon deleted successfully",
        });
    } catch (error) {
        console.error("Delete admin coupon error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete admin coupon",
        });
    }
};
