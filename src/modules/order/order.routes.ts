
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    createOrderController,
    getOrderByIdController,
    getOrderByStripeSessionIdController,
    getMyOrdersController,
    stripeWebhookController,
    updateStoreOrderStatusController,
    getManagerOrdersController,
} from "./order.controller.js";

const router = Router();

// ============================================
// Public Stripe Webhook
// ============================================

// Stripe webhook must remain public.
// Verify Stripe signature inside the controller.
router.post("/webhook", stripeWebhookController);

// ============================================
// Customer Routes
// ============================================

router.post(
    "/",
    authenticate,
    authorize("CUSTOMER"),
    createOrderController,
);

router.get(
    "/my-orders",
    authenticate,
    authorize("CUSTOMER"),
    getMyOrdersController,
);

router.get(
    "/session/:sessionId",
    authenticate,
    authorize("CUSTOMER"),
    getOrderByStripeSessionIdController,
);

router.get(
    "/:orderId",
    authenticate,
    authorize("CUSTOMER"),
    getOrderByIdController,
);

// ============================================
// Store Manager Routes
// ============================================

router.get(
    "/manager/orders",
    authenticate,
    authorize("STORE_MANAGER"),
    getManagerOrdersController,
);

router.patch(
    "/store-orders/:storeOrderId/status",
    authenticate,
    authorize("STORE_MANAGER"),
    updateStoreOrderStatusController,
);

export default router;
