
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    getAdminDashboardStatsController,
    getAdminUsersController,
    updateAdminUserStatusController,
} from "./admin.controller.js";

import {
    getAdminStoreByIdController,
    getAdminStoresController,
} from "./admin.store.controller.js";

import {
    getAdminOrdersController,
    getAdminOrderByIdController,
} from "./admin.order.controller.js";
import { getAdminAnalyticsController } from "./admin.analytics.controller.js";
import { getAdminCommissionController } from "./admin.commission.controller.js";
import { createAdminCouponController, deleteAdminCouponController, getAdminCouponByIdController, getAdminCouponsController, updateAdminCouponController } from "./admin.coupon.controller.js";

const router = Router();

// All routes require authentication and ADMIN role
router.use(authenticate);
router.use(authorize("ADMIN"));

// ============================================
// Admin Dashboard
// ============================================

router.get(
    "/dashboard/stats",
    getAdminDashboardStatsController,
);

// ============================================
// Admin User Management
// ============================================

router.get(
    "/users",
    getAdminUsersController,
);

router.patch(
    "/users/:userId/status",
    updateAdminUserStatusController,
);

// ============================================
// Admin Store Management
// ============================================

router.get(
    "/stores",
    getAdminStoresController,
);

router.get(
    "/stores/:storeId",
    getAdminStoreByIdController,
);

// ============================================
// Admin Order Management (Read Only)
// ============================================

router.get(
    "/orders",
    getAdminOrdersController,
);

router.get(
    "/orders/:orderId",
    getAdminOrderByIdController,
);


// ============================================
// Admin Analytics
// ============================================

router.get(
    "/analytics",
    getAdminAnalyticsController,
);

router.get("/commission", getAdminCommissionController);


// ============================================
// Admin Coupon Management
// ============================================

router.post("/coupons", createAdminCouponController);

router.get("/coupons", getAdminCouponsController);

router.get("/coupons/:id", getAdminCouponByIdController);

router.patch("/coupons/:id", updateAdminCouponController);

router.delete("/coupons/:id", deleteAdminCouponController);
export default router;
