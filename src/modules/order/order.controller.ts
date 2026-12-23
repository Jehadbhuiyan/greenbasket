
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { createOrderSchema } from "./order.validation.js";

import {
    createOrder,
    createStripeCheckoutSession,
    saveStripeSessionId,
    releaseOrderReservation,
    confirmStripePayment,
    getOrderById,
    getOrderByStripeSessionId,
    getMyOrders,
    updateStoreOrderStatus,
    getManagerOrders,
} from "./order.service.js";
import type Stripe from "stripe";
import { stripe } from "../../config/stripe.js";
import { env } from "../../config/env.js";


// ============================================
// Get Logged-in User ID
// ============================================

const getUserId = (req: Request): string | null => {
    return req.user?.id ?? null;
};

// ============================================
// Handle Order Errors
// ============================================

const handleOrderError = (
    error: unknown,
    res: Response,
): void => {
    if (error instanceof Error) {
        const message = error.message;

        switch (true) {
            case message === "CART_EMPTY":
                res.status(400).json({
                    success: false,
                    message: "Your cart is empty.",
                });
                return;

            case message === "DUPLICATE_CART_PRODUCTS":
                res.status(400).json({
                    success: false,
                    message: "Duplicate products found in cart.",
                });
                return;

            case message === "PRODUCT_UNAVAILABLE":
            case message === "PRODUCT_NOT_FOUND":
                res.status(404).json({
                    success: false,
                    message: "One or more products are unavailable.",
                });
                return;

            case message.startsWith("INSUFFICIENT_STOCK"):
            case message === "INSUFFICIENT_STOCK_DURING_CHECKOUT":
                res.status(400).json({
                    success: false,
                    message: message.startsWith("INSUFFICIENT_STOCK:")
                        ? message.replace("INSUFFICIENT_STOCK:", "").trim() +
                        " has insufficient stock."
                        : "Insufficient stock. Please update your cart.",
                });
                return;

            case message.startsWith("INVALID_OR_EXPIRED_COUPON"):
                res.status(400).json({
                    success: false,
                    message: "Invalid, expired or unavailable coupon.",
                });
                return;

            case message === "COUPON_NOT_APPLICABLE":
                res.status(400).json({
                    success: false,
                    message: "This coupon is not applicable to your products.",
                });
                return;

            case message.startsWith("MINIMUM_ORDER_AMOUNT"):
                res.status(400).json({
                    success: false,
                    message: `Minimum order amount is ${message.split(":")[1]?.trim()}.`,
                });
                return;

            case message === "COUPON_USAGE_LIMIT_REACHED":
                res.status(400).json({
                    success: false,
                    message: "Coupon usage limit has been reached.",
                });
                return;

            case message === "STORE_NOT_FOUND":
                res.status(404).json({
                    success: false,
                    message: "Store information not found.",
                });
                return;

            case message === "INVALID_STORE_INFORMATION":
                res.status(500).json({
                    success: false,
                    message: "Store information is incomplete.",
                });
                return;

            case message === "ORDER_CREATION_FAILED":
                res.status(500).json({
                    success: false,
                    message: "Order creation failed.",
                });
                return;

            case message === "INVALID_ORDER_AMOUNT":
                res.status(400).json({
                    success: false,
                    message: "Invalid order amount.",
                });
                return;

            default:
                break;
        }
    }

    console.error("Order error:", error);

    res.status(500).json({
        success: false,
        message: "Something went wrong while creating your order.",
    });
};

// ============================================
// Create Order + Stripe Checkout
// ============================================

export const createOrderController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    let orderId: ObjectId | null = null;

    try {
        const userId = getUserId(req);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const validation = createOrderSchema.safeParse({
            body: req.body,
        });

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed.",
                errors: validation.error.issues,
            });
            return;
        }

        // 1. Create order and reserve stock.
        const order = await createOrder(
            userId,
            validation.data.body,
        );

        if (!order._id) {
            throw new Error("ORDER_ID_MISSING");
        }

        orderId = order._id;

        // 2. Create Stripe Checkout Session.
        const checkout = await createStripeCheckoutSession(order);

        // 3. Save Stripe Session ID.
        await saveStripeSessionId(
            order._id,
            checkout.sessionId,
        );

        // 4. Send Checkout URL to frontend.
        res.status(201).json({
            success: true,
            message: "Order created. Redirect to Stripe Checkout.",
            data: {
                order,
                checkoutUrl: checkout.checkoutUrl,
                sessionId: checkout.sessionId,
            },
        });
    } catch (error) {
        // Release stock and coupon usage if Stripe setup fails.
        if (orderId) {
            try {
                await releaseOrderReservation(
                    orderId,
                    "Stripe Checkout session creation failed.",
                );
            } catch (releaseError) {
                console.error(
                    "Order reservation release failed:",
                    releaseError,
                );
            }
        }

        handleOrderError(error, res);
    }
};



export const stripeWebhookController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    const signature = req.headers["stripe-signature"];

    if (!signature || typeof signature !== "string") {
        res.status(400).json({
            success: false,
            message: "Missing Stripe signature.",
        });
        return;
    }

    if (!env.STRIPE_WEBHOOK_SECRET) {
        res.status(500).json({
            success: false,
            message: "Stripe webhook is not configured.",
        });
        return;
    }

    let event: Stripe.Event;

    try {
        event = stripe.webhooks.constructEvent(
            req.body as Buffer,
            signature,
            env.STRIPE_WEBHOOK_SECRET,
        );
    } catch (error) {
        console.error("Stripe signature verification failed:", error);

        res.status(400).json({
            success: false,
            message: "Invalid Stripe webhook signature.",
        });
        return;
    }

    try {
        switch (event.type) {
            case "checkout.session.completed": {
                const checkoutSession = event.data.object as Stripe.Checkout.Session;

                if (checkoutSession.payment_status !== "paid") {
                    break;
                }

                await confirmStripePayment(
                    checkoutSession.id,
                    typeof checkoutSession.payment_intent === "string"
                        ? checkoutSession.payment_intent
                        : checkoutSession.payment_intent?.id ?? null,
                );

                break;
            }

            case "checkout.session.expired": {
                const checkoutSession = event.data.object as Stripe.Checkout.Session;
                const orderId = checkoutSession.metadata?.orderId;

                if (orderId && ObjectId.isValid(orderId)) {
                    await releaseOrderReservation(
                        new ObjectId(orderId),
                        "Stripe Checkout session expired.",
                    );
                }

                break;
            }

            default:
                console.log(`Unhandled Stripe event: ${event.type}`);
        }

        res.status(200).json({
            success: true,
            received: true,
        });
    } catch (error) {
        console.error("Stripe webhook processing failed:", error);

        res.status(500).json({
            success: false,
            message: "Webhook processing failed.",
        });
    }
};


// ============================================
// Get Single Order
// ============================================

export const getOrderByIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);
        const orderId = req.params.orderId;

        if (typeof orderId !== "string" || !ObjectId.isValid(orderId)) {
            res.status(400).json({
                success: false,
                message: "Invalid order ID.",
            });
            return;
        }
        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!orderId || !ObjectId.isValid(orderId)) {
            res.status(400).json({
                success: false,
                message: "Invalid order ID.",
            });
            return;
        }

        const order = await getOrderById(
            new ObjectId(orderId),
            userId,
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
            message: "Order retrieved successfully.",
            data: {
                order,
            },
        });
    } catch (error) {
        console.error("Get order error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve order.",
        });
    }
};

// ============================================
// Get Order By Stripe Session ID
// ============================================

export const getOrderByStripeSessionIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);
        const sessionId = req.params.sessionId;

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (
            typeof sessionId !== "string" ||
            !sessionId.trim() ||
            sessionId.length > 255
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid Stripe session ID.",
            });
            return;
        }

        const order = await getOrderByStripeSessionId(
            sessionId,
            userId,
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
            message: "Order retrieved successfully.",
            data: { order },
        });
    } catch (error) {
        console.error("Get order by session ID error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve order.",
        });
    }
};


// ============================================
// Get My Orders
// ============================================

export const getMyOrdersController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const pageValue = req.query.page ?? "1";
        const limitValue = req.query.limit ?? "10";

        const page = Number(pageValue);
        const limit = Number(limitValue);

        if (
            typeof pageValue !== "string" ||
            typeof limitValue !== "string" ||
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 50
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid pagination parameters.",
            });
            return;
        }

        const result = await getMyOrders(
            userId,
            page,
            limit,
        );

        res.status(200).json({
            success: true,
            message: "Your orders retrieved successfully.",
            data: result,
        });
    } catch (error) {
        console.error("Get my orders error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve your orders.",
        });
    }
};


// ============================================
// Update Store Order Status (Store Manager)
// ============================================

export const updateStoreOrderStatusController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const user = req.user;

        if (!user) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        // 1. Check Store Manager role
        if (user.role !== "STORE_MANAGER") {
            res.status(403).json({
                success: false,
                message: "Only store managers can update order status.",
            });
            return;
        }

        // 2. Validate Store Order ID
        const storeOrderId = req.params.storeOrderId;

        if (
            typeof storeOrderId !== "string" ||
            !ObjectId.isValid(storeOrderId)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid store order ID.",
            });
            return;
        }

        // 3. Validate request body
        const { status } = req.body as {
            status?: string;
        };

        if (
            !["PROCESSING", "SHIPPED", "DELIVERED"].includes(
                status ?? "",
            )
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid order status.",
            });
            return;
        }

        // 4. Update Store Order
        await updateStoreOrderStatus(
            new ObjectId(storeOrderId),
            user.id,
            status as "PROCESSING" | "SHIPPED" | "DELIVERED",
        );

        res.status(200).json({
            success: true,
            message: "Store order status updated successfully.",
        });
    } catch (error) {
        if (error instanceof Error) {
            switch (error.message) {
                case "STORE_ORDER_NOT_FOUND":
                    res.status(404).json({
                        success: false,
                        message: "Store order not found.",
                    });
                    return;

                case "ORDER_PAYMENT_NOT_COMPLETED":
                    res.status(400).json({
                        success: false,
                        message: "Order payment has not been completed.",
                    });
                    return;

                case "INVALID_STATUS_TRANSITION":
                    res.status(400).json({
                        success: false,
                        message: "Invalid order status transition.",
                    });
                    return;

                case "STORE_ORDER_STATUS_UPDATE_FAILED":
                    res.status(409).json({
                        success: false,
                        message: "Order status update conflict. Please try again.",
                    });
                    return;
            }
        }

        console.error("Update store order status error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update store order status.",
        });
    }
};


// ============================================
// Get Store Manager Orders
// ============================================

export const getManagerOrdersController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const user = req.user;

        if (!user) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (user.role !== "STORE_MANAGER") {
            res.status(403).json({
                success: false,
                message: "Only store managers can access these orders.",
            });
            return;
        }

        const pageValue = req.query.page ?? "1";
        const limitValue = req.query.limit ?? "10";

        const page = Number(pageValue);
        const limit = Number(limitValue);

        if (
            typeof pageValue !== "string" ||
            typeof limitValue !== "string" ||
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 50
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid pagination parameters.",
            });
            return;
        }

        const result = await getManagerOrders(
            user.id,
            page,
            limit,
        );

        res.status(200).json({
            success: true,
            message: "Store manager orders retrieved successfully.",
            data: result,
        });
    } catch (error) {
        console.error("Get manager orders error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve manager orders.",
        });
    }
};
