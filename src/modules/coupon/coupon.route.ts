
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    createCouponController,
    getMyCouponsController,
    getCouponByIdController,
    updateCouponController,
    deleteCouponController,
    getAvailableCouponsController,
    validateCouponController,
} from "./coupon.controller.js";

const couponRoute = Router();

// ============================================
// Public Routes
// ============================================

// Get currently available coupons for Shop Page
couponRoute.get(
    "/available",
    getAvailableCouponsController,
);

// ============================================
// Customer Routes
// ============================================

couponRoute.post(
    "/validate",
    authenticate,
    authorize("CUSTOMER"),
    validateCouponController,
);

// ============================================
// Store Manager Routes
// ============================================

couponRoute.use(authenticate);
couponRoute.use(authorize("STORE_MANAGER"));

// Create Coupon
couponRoute.post("/", createCouponController);

// Get Manager's Coupons
couponRoute.get("/my-coupons", getMyCouponsController);

// Get Single Coupon
couponRoute.get("/:id", getCouponByIdController);

// Update Coupon
couponRoute.patch("/:id", updateCouponController);

// Delete Coupon
couponRoute.delete("/:id", deleteCouponController);

export default couponRoute;
