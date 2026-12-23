
import { ObjectId } from "mongodb";

import { client, getDatabase } from "../../config/database.js";

import type { Cart } from "../cart/cart.interface.js";
import type { Product } from "../product/product.interface.js";
import type { Coupon } from "../coupon/coupon.interface.js";

import { stripe } from "../../config/stripe.js";
import { env } from "../../config/env.js";

import type {
    AppliedCoupon,
    Order,
    OrderItem,
    StoreOrder,
} from "./order.interface.js";

import type { CreateOrderInput } from "./order.validation.js";

// ============================================
// Constants
// ============================================

const RESERVATION_DURATION = 30 * 60 * 1000;
const EXPIRATION_BATCH_SIZE = 50;

// ============================================
// Helper Functions
// ============================================

const roundMoney = (amount: number): number =>
    Number(amount.toFixed(2));

const generateOrderNumber = (): string => {
    const timestamp = Date.now().toString();
    const random = Math.floor(1000 + Math.random() * 9000);

    return `GB-${timestamp}-${random}`;
};

const getDeliveryCharge = (city: string): number =>
    city.trim().toLowerCase().includes("dhaka") ? 60 : 120;

/**
 * Convert a product's storeId into a valid MongoDB ObjectId.
 *
 * Supports:
 * - ObjectId
 * - 24-character hexadecimal string
 * - Object containing _id, id or $oid
 */
const normalizeStoreId = (value: unknown): ObjectId => {
    let storeIdValue: unknown = value;

    if (
        storeIdValue !== null &&
        typeof storeIdValue === "object" &&
        !(storeIdValue instanceof ObjectId)
    ) {
        const storeObject = storeIdValue as {
            _id?: unknown;
            id?: unknown;
            $oid?: unknown;
        };

        storeIdValue =
            storeObject._id ??
            storeObject.id ??
            storeObject.$oid;
    }

    if (storeIdValue instanceof ObjectId) {
        return new ObjectId(storeIdValue.toHexString());
    }

    if (
        typeof storeIdValue === "string" &&
        /^[0-9a-fA-F]{24}$/.test(storeIdValue)
    ) {
        return new ObjectId(storeIdValue);
    }

    throw new Error("INVALID_PRODUCT_STORE_ID");
};

// ============================================
// Create Order
// ============================================

export const createOrder = async (
    userId: string,
    payload: CreateOrderInput,
): Promise<Order> => {
    const database = getDatabase();

    const carts = database.collection<Cart>("carts");
    const products = database.collection<Product>("products");
    const coupons = database.collection<Coupon>("coupons");
    const stores = database.collection("stores");
    const categories = database.collection("categories");
    const orders = database.collection<Order>("orders");

    const session = client.startSession();

    let createdOrder: Order | null = null;

    try {
        await session.withTransaction(async () => {
            // 1. Get user's cart
            const cart = await carts.findOne(
                { userId },
                { session },
            );

            if (!cart || cart.items.length === 0) {
                throw new Error("CART_EMPTY");
            }

            // 2. Get product IDs from cart
            const productIds = [
                ...new Map(
                    cart.items.map((item) => [
                        item.productId.toString(),
                        item.productId,
                    ]),
                ).values(),
            ];

            // 3. Get active products
            const productList = await products.find(
                {
                    _id: { $in: productIds },
                    status: "ACTIVE",
                },
                { session },
            ).toArray();

            if (productList.length !== productIds.length) {
                throw new Error("PRODUCT_UNAVAILABLE");
            }

            // ========================================
            // 4. Validate Store and Category Status
            // ========================================

            // Normalize and collect unique store IDs.
            const storeIds = [
                ...new Map(
                    productList.map((product) => {
                        let storeId: ObjectId;

                        try {
                            storeId = normalizeStoreId(
                                product.storeId as unknown,
                            );
                        } catch {
                            throw new Error(
                                `INVALID_PRODUCT_STORE_ID: Product "${product.name}"`,
                            );
                        }

                        return [
                            storeId.toString(),
                            storeId,
                        ];
                    }),
                ).values(),
            ];

            // Collect unique category IDs.
            const categoryIds = [
                ...new Map(
                    productList.map((product) => {
                        if (
                            !(product.categoryId instanceof ObjectId)
                        ) {
                            throw new Error(
                                `INVALID_PRODUCT_CATEGORY_ID: Product "${product.name}"`,
                            );
                        }

                        return [
                            product.categoryId.toString(),
                            product.categoryId,
                        ];
                    }),
                ).values(),
            ];

            // Get only active stores.
            const activeStores = await stores.find(
                {
                    _id: { $in: storeIds },
                    status: "ACTIVE",
                },
                { session },
            ).toArray();

            if (activeStores.length !== storeIds.length) {
                throw new Error("STORE_UNAVAILABLE");
            }

            const storeMap = new Map(
                activeStores.map((store) => [
                    store._id.toString(),
                    store,
                ]),
            );

            // Get only active categories.
            const activeCategories = await categories.find(
                {
                    _id: { $in: categoryIds },
                    status: "ACTIVE",
                },
                { session },
            ).toArray();

            if (activeCategories.length !== categoryIds.length) {
                throw new Error("CATEGORY_UNAVAILABLE");
            }

            // ========================================
            // 5. Build Product Map
            // ========================================

            const productMap = new Map(
                productList.map((product) => [
                    product._id!.toString(),
                    product,
                ]),
            );

            // ========================================
            // 6. Build Order Items
            // ========================================

            const orderItems: OrderItem[] = [];

            for (const cartItem of cart.items) {
                const product = productMap.get(
                    cartItem.productId.toString(),
                );

                if (!product) {
                    throw new Error("PRODUCT_NOT_FOUND");
                }

                // Normalize product storeId.
                let normalizedStoreId: ObjectId;

                try {
                    normalizedStoreId = normalizeStoreId(
                        product.storeId as unknown,
                    );
                } catch {
                    throw new Error(
                        `INVALID_PRODUCT_STORE_ID: Product "${product.name}" has an invalid storeId`,
                    );
                }

                // Check available stock.
                const availableStock = Math.max(
                    0,
                    product.stock - (product.reservedStock ?? 0),
                );

                if (
                    cartItem.quantity <= 0 ||
                    cartItem.quantity > availableStock
                ) {
                    throw new Error(
                        `INSUFFICIENT_STOCK: ${product.name}`,
                    );
                }

                // Calculate product price from database.
                const price =
                    typeof product.discountPrice === "number" &&
                        product.discountPrice > 0 &&
                        product.discountPrice < product.price
                        ? product.discountPrice
                        : product.price;

                orderItems.push({
                    productId: product._id!,
                    name: product.name,
                    image: product.image,
                    unit: product.unit,
                    price,
                    quantity: cartItem.quantity,
                    subtotal: roundMoney(
                        price * cartItem.quantity,
                    ),
                    storeId: normalizedStoreId,
                });
            }

            // ========================================
            // 7. Group Products By Store
            // ========================================

            const storeGroups = new Map<string, OrderItem[]>();

            for (const item of orderItems) {
                const storeId = item.storeId.toString();

                const existingItems =
                    storeGroups.get(storeId) ?? [];

                existingItems.push(item);
                storeGroups.set(storeId, existingItems);
            }

            // ========================================
            // 8. Validate Coupon Requests
            // ========================================

            const couponRequests = (payload.coupons ?? []).map(
                (coupon) => ({
                    ...coupon,
                    storeId: coupon.storeId.toLowerCase(),
                }),
            );

            const requestedStoreIds = new Set(
                couponRequests.map(
                    (coupon) => coupon.storeId,
                ),
            );

            if (
                requestedStoreIds.size !== couponRequests.length
            ) {
                throw new Error(
                    "Only one coupon per store is allowed",
                );
            }

            for (const couponRequest of couponRequests) {
                if (!storeGroups.has(couponRequest.storeId)) {
                    throw new Error(
                        "Coupon store does not exist in cart",
                    );
                }
            }

            // ========================================
            // 9. Create Child Store Orders
            // ========================================

            const now = new Date();

            const storeOrders: StoreOrder[] = [];

            for (const [storeIdString, items] of storeGroups) {
                const storeId = new ObjectId(storeIdString);

                // Use previously validated active store.
                const store = storeMap.get(storeIdString);

                if (!store) {
                    throw new Error("STORE_UNAVAILABLE");
                }

                if (
                    typeof store.managerId !== "string" ||
                    typeof store.storeName !== "string"
                ) {
                    throw new Error(
                        "INVALID_STORE_INFORMATION",
                    );
                }

                const subtotal = roundMoney(
                    items.reduce(
                        (sum, item) => sum + item.subtotal,
                        0,
                    ),
                );

                let discount = 0;
                let appliedCoupon: AppliedCoupon | undefined;

                const couponRequest = couponRequests.find(
                    (coupon) =>
                        coupon.storeId === storeIdString,
                );

                // ====================================
                // 10. Validate and Apply Coupon
                // ====================================

                if (couponRequest) {
                    const coupon = await coupons.findOne(
                        {
                            code: couponRequest.code,
                            storeId,
                            status: "ACTIVE",
                            startDate: { $lte: now },
                            expiryDate: { $gte: now },
                            $expr: {
                                $lt: [
                                    "$usedCount",
                                    "$usageLimit",
                                ],
                            },
                        },
                        { session },
                    );

                    if (!coupon) {
                        throw new Error(
                            `INVALID_OR_EXPIRED_COUPON: ${couponRequest.code}`,
                        );
                    }

                    let eligibleSubtotal = 0;

                    for (const item of items) {
                        const isEligible =
                            coupon.scope === "ALL_PRODUCTS" ||
                            (coupon.productIds ?? []).some(
                                (id) =>
                                    id.toString() ===
                                    item.productId.toString(),
                            );

                        if (isEligible) {
                            eligibleSubtotal += item.subtotal;
                        }
                    }

                    if (eligibleSubtotal <= 0) {
                        throw new Error("COUPON_NOT_APPLICABLE");
                    }

                    if (subtotal < coupon.minOrderAmount) {
                        throw new Error(
                            `MINIMUM_ORDER_AMOUNT: ${coupon.minOrderAmount}`,
                        );
                    }

                    if (coupon.discountType === "PERCENTAGE") {
                        discount =
                            (eligibleSubtotal *
                                coupon.discountValue) /
                            100;

                        if (coupon.maxDiscount != null) {
                            discount = Math.min(
                                discount,
                                coupon.maxDiscount,
                            );
                        }
                    } else {
                        discount = Math.min(
                            coupon.discountValue,
                            eligibleSubtotal,
                        );
                    }

                    discount = roundMoney(discount);

                    appliedCoupon = {
                        couponId: coupon._id!,
                        code: coupon.code,
                        discountType: coupon.discountType,
                        discountValue: coupon.discountValue,
                        discountAmount: discount,
                    };

                    // Increment coupon usage.
                    const couponUpdate = await coupons.updateOne(
                        {
                            _id: coupon._id,
                            status: "ACTIVE",
                            expiryDate: { $gte: now },
                            startDate: { $lte: now },
                            $expr: {
                                $lt: [
                                    "$usedCount",
                                    "$usageLimit",
                                ],
                            },
                        },
                        {
                            $inc: { usedCount: 1 },
                            $set: { updatedAt: now },
                        },
                        { session },
                    );

                    if (couponUpdate.modifiedCount !== 1) {
                        throw new Error(
                            "COUPON_USAGE_LIMIT_REACHED",
                        );
                    }
                }

                // ====================================
                // 11. Calculate Delivery Charge
                // ====================================

                const deliveryCharge = getDeliveryCharge(
                    payload.deliveryAddress.city,
                );

                const total = roundMoney(
                    subtotal - discount + deliveryCharge,
                );

                const storeOrder: StoreOrder = {
                    _id: new ObjectId(),
                    storeId,
                    storeName: store.storeName,
                    managerId: store.managerId,
                    items,
                    subtotal,
                    discount,
                    deliveryCharge,
                    total,
                    ...(appliedCoupon
                        ? { coupon: appliedCoupon }
                        : {}),
                    status: "PENDING",
                    createdAt: now,
                    updatedAt: now,
                };

                storeOrders.push(storeOrder);
            }

            // ========================================
            // 12. Calculate Parent Order Totals
            // ========================================

            const subtotal = roundMoney(
                storeOrders.reduce(
                    (sum, order) => sum + order.subtotal,
                    0,
                ),
            );

            const discount = roundMoney(
                storeOrders.reduce(
                    (sum, order) => sum + order.discount,
                    0,
                ),
            );

            const deliveryCharge = roundMoney(
                storeOrders.reduce(
                    (sum, order) => sum + order.deliveryCharge,
                    0,
                ),
            );

            const total = roundMoney(
                subtotal - discount + deliveryCharge,
            );

            // ========================================
            // 13. Create Parent Order
            // ========================================

            const reservationExpiresAt = new Date(
                now.getTime() + RESERVATION_DURATION,
            );

            const order: Order = {
                orderNumber: generateOrderNumber(),
                userId,
                items: orderItems,
                storeOrders,

                deliveryAddress: {
                    fullName: payload.deliveryAddress.fullName,
                    phone: payload.deliveryAddress.phone,
                    city: payload.deliveryAddress.city,
                    area: payload.deliveryAddress.area,
                    address: payload.deliveryAddress.address,
                    ...(payload.deliveryAddress.note
                        ? {
                            note: payload.deliveryAddress.note,
                        }
                        : {}),
                },

                payment: {
                    method: "STRIPE",
                    status: "PENDING",
                },

                subtotal,
                discount,
                deliveryCharge,
                total,
                status: "PENDING",

                reservationExpiresAt,

                createdAt: now,
                updatedAt: now,
            };

            const orderResult = await orders.insertOne(
                order,
                { session },
            );

            createdOrder = {
                ...order,
                _id: orderResult.insertedId,
            };

            // ========================================
            // 14. Reserve Product Stock Atomically
            // ========================================

            for (const cartItem of cart.items) {
                const stockUpdate = await products.updateOne(
                    {
                        _id: cartItem.productId,
                        status: "ACTIVE",
                        $expr: {
                            $gte: [
                                {
                                    $subtract: [
                                        "$stock",
                                        {
                                            $ifNull: [
                                                "$reservedStock",
                                                0,
                                            ],
                                        },
                                    ],
                                },
                                cartItem.quantity,
                            ],
                        },
                    },
                    {
                        $inc: {
                            reservedStock: cartItem.quantity,
                        },
                        $set: {
                            updatedAt: now,
                        },
                    },
                    { session },
                );

                if (stockUpdate.modifiedCount !== 1) {
                    throw new Error(
                        "INSUFFICIENT_STOCK_DURING_CHECKOUT",
                    );
                }
            }

            // Cart will be cleared after successful payment.
        });

        if (!createdOrder) {
            throw new Error("ORDER_CREATION_FAILED");
        }

        return createdOrder;
    } finally {
        await session.endSession();
    }
};

// ============================================
// Release Expired Order Reservations
// ============================================

export const releaseExpiredOrderReservations =
    async (): Promise<number> => {
        const database = getDatabase();

        const orders = database.collection<Order>("orders");
        const products = database.collection<Product>("products");
        const coupons = database.collection<Coupon>("coupons");

        const session = client.startSession();

        let releasedCount = 0;

        try {
            await session.withTransaction(async () => {
                releasedCount = 0;

                const now = new Date();

                const expiredOrders = await orders.find(
                    {
                        status: "PENDING",
                        "payment.status": "PENDING",
                        reservationExpiresAt: { $lte: now },
                        reservationReleasedAt: { $exists: false },
                    },
                    { session },
                )
                    .sort({ reservationExpiresAt: 1 })
                    .limit(EXPIRATION_BATCH_SIZE)
                    .toArray();

                for (const order of expiredOrders) {
                    if (!order._id) {
                        continue;
                    }

                    // Claim order for release.
                    const orderUpdate = await orders.updateOne(
                        {
                            _id: order._id,
                            status: "PENDING",
                            "payment.status": "PENDING",
                            reservationExpiresAt: { $lte: now },
                            reservationReleasedAt: { $exists: false },
                        },
                        {
                            $set: {
                                status: "CANCELLED",
                                "payment.status": "CANCELLED",
                                "payment.cancelledAt": now,
                                "storeOrders.$[].status": "CANCELLED",
                                "storeOrders.$[].updatedAt": now,
                                reservationReleasedAt: now,
                                updatedAt: now,
                            },
                        },
                        { session },
                    );

                    if (orderUpdate.modifiedCount !== 1) {
                        continue;
                    }

                    // Release reserved stock.
                    for (const item of order.items) {
                        const stockUpdate = await products.updateOne(
                            {
                                _id: item.productId,
                                $expr: {
                                    $gte: [
                                        {
                                            $ifNull: [
                                                "$reservedStock",
                                                0,
                                            ],
                                        },
                                        item.quantity,
                                    ],
                                },
                            },
                            {
                                $inc: {
                                    reservedStock: -item.quantity,
                                },
                                $set: {
                                    updatedAt: now,
                                },
                            },
                            { session },
                        );

                        if (stockUpdate.modifiedCount !== 1) {
                            throw new Error(
                                `RESERVED_STOCK_RELEASE_FAILED: ${item.productId.toString()}`,
                            );
                        }
                    }

                    // Restore coupon usage.
                    for (const storeOrder of order.storeOrders) {
                        if (!storeOrder.coupon) {
                            continue;
                        }

                        await coupons.updateOne(
                            {
                                _id: storeOrder.coupon.couponId,
                                usedCount: { $gt: 0 },
                            },
                            {
                                $inc: { usedCount: -1 },
                                $set: { updatedAt: now },
                            },
                            { session },
                        );
                    }

                    releasedCount++;
                }
            });

            return releasedCount;
        } finally {
            await session.endSession();
        }
    };

// ============================================
// Save Stripe Checkout Session
// ============================================

export const saveStripeSessionId = async (
    orderId: ObjectId,
    stripeSessionId: string,
): Promise<void> => {
    const orders = getDatabase().collection<Order>("orders");

    const result = await orders.updateOne(
        {
            _id: orderId,
            status: "PENDING",
            "payment.status": "PENDING",
            reservationReleasedAt: { $exists: false },
        },
        {
            $set: {
                "payment.stripeSessionId": stripeSessionId,
                updatedAt: new Date(),
            },
        },
    );

    if (result.modifiedCount !== 1) {
        throw new Error("STRIPE_SESSION_SAVE_FAILED");
    }
};

// ============================================
// Create Stripe Checkout Session
// ============================================

export const createStripeCheckoutSession = async (
    order: Order,
): Promise<{ sessionId: string; checkoutUrl: string }> => {
    if (!order._id) {
        throw new Error("ORDER_ID_MISSING");
    }

    if (order.total <= 0) {
        throw new Error("INVALID_ORDER_AMOUNT");
    }

    const expiresAt = order.reservationExpiresAt;

    if (!expiresAt || expiresAt.getTime() <= Date.now()) {
        throw new Error("ORDER_RESERVATION_EXPIRED");
    }

    const stripeSession = await stripe.checkout.sessions.create({
        mode: "payment",



        line_items: [
            {
                price_data: {
                    currency: env.STRIPE_CURRENCY,
                    product_data: {
                        name: `GreenBasket Order ${order.orderNumber}`,
                        description: "Multi-store grocery order",
                    },
                    unit_amount: Math.round(order.total * 100),
                },
                quantity: 1,
            },
        ],

        success_url: `${env.FRONTEND_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,

        cancel_url: `${env.FRONTEND_URL}/checkout/cancel?orderId=${order._id.toString()}`,

        metadata: {
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
            userId: order.userId,
        },

        expires_at: Math.floor(expiresAt.getTime() / 1000),
    });

    if (!stripeSession.url) {
        throw new Error("STRIPE_CHECKOUT_URL_MISSING");
    }

    return {
        sessionId: stripeSession.id,
        checkoutUrl: stripeSession.url,
    };
};

// ============================================
// Release Order Reservation
// ============================================

export const releaseOrderReservation = async (
    orderId: ObjectId,
    failureReason: string,
): Promise<void> => {
    const database = getDatabase();

    const orders = database.collection<Order>("orders");
    const products = database.collection<Product>("products");
    const coupons = database.collection<Coupon>("coupons");

    const session = client.startSession();

    try {
        await session.withTransaction(async () => {
            const now = new Date();

            const order = await orders.findOne(
                {
                    _id: orderId,
                    status: "PENDING",
                    "payment.status": "PENDING",
                    reservationReleasedAt: { $exists: false },
                },
                { session },
            );

            if (!order) {
                return;
            }

            const orderUpdate = await orders.updateOne(
                {
                    _id: orderId,
                    status: "PENDING",
                    "payment.status": "PENDING",
                    reservationReleasedAt: { $exists: false },
                },
                {
                    $set: {
                        status: "CANCELLED",
                        "payment.status": "FAILED",
                        "payment.failedAt": now,
                        "payment.failureReason": failureReason,
                        "storeOrders.$[].status": "CANCELLED",
                        "storeOrders.$[].updatedAt": now,
                        reservationReleasedAt: now,
                        updatedAt: now,
                    },
                },
                { session },
            );

            if (orderUpdate.modifiedCount !== 1) {
                return;
            }

            // Release reserved stock.
            for (const item of order.items) {
                const result = await products.updateOne(
                    {
                        _id: item.productId,
                        $expr: {
                            $gte: [
                                { $ifNull: ["$reservedStock", 0] },
                                item.quantity,
                            ],
                        },
                    },
                    {
                        $inc: {
                            reservedStock: -item.quantity,
                        },
                        $set: { updatedAt: now },
                    },
                    { session },
                );

                if (result.modifiedCount !== 1) {
                    throw new Error(
                        `RESERVED_STOCK_RELEASE_FAILED: ${item.productId.toString()}`,
                    );
                }
            }

            // Restore coupon usage.
            for (const storeOrder of order.storeOrders) {
                if (!storeOrder.coupon) {
                    continue;
                }

                await coupons.updateOne(
                    {
                        _id: storeOrder.coupon.couponId,
                        usedCount: { $gt: 0 },
                    },
                    {
                        $inc: { usedCount: -1 },
                        $set: { updatedAt: now },
                    },
                    { session },
                );
            }
        });
    } finally {
        await session.endSession();
    }
};

// ============================================
// Confirm Stripe Payment
// ============================================

export const confirmStripePayment = async (
    stripeSessionId: string,
    paymentIntentId: string | null,
): Promise<void> => {
    const database = getDatabase();

    const orders = database.collection<Order>("orders");
    const products = database.collection<Product>("products");
    const carts = database.collection<Cart>("carts");

    const session = client.startSession();

    try {
        await session.withTransaction(async () => {
            const order = await orders.findOne(
                {
                    "payment.stripeSessionId": stripeSessionId,
                },
                { session },
            );

            if (!order || !order._id) {
                throw new Error("ORDER_NOT_FOUND");
            }

            // Idempotency: never deduct stock twice.
            if (order.payment.status === "PAID") {
                return;
            }

            if (
                order.status !== "PENDING" ||
                order.payment.status !== "PENDING" ||
                order.reservationReleasedAt
            ) {
                throw new Error(
                    "ORDER_RESERVATION_ALREADY_RELEASED",
                );
            }

            const now = new Date();

            // Confirm payment, keep order statuses PENDING.
            const orderUpdate = await orders.updateOne(
                {
                    _id: order._id,
                    status: "PENDING",
                    "payment.status": "PENDING",
                    reservationReleasedAt: { $exists: false },
                },
                {
                    $set: {
                        "payment.status": "PAID",
                        "payment.paidAt": now,
                        ...(paymentIntentId
                            ? {
                                "payment.paymentIntentId": paymentIntentId,
                                "payment.transactionId": paymentIntentId,
                            }
                            : {}),
                        updatedAt: now,
                    },
                },
                { session },
            );

            if (orderUpdate.modifiedCount !== 1) {
                throw new Error("ORDER_CONFIRMATION_FAILED");
            }

            // Deduct purchased stock and release reserved stock.
            for (const item of order.items) {
                const stockUpdate = await products.updateOne(
                    {
                        _id: item.productId,
                        stock: { $gte: item.quantity },
                        $expr: {
                            $gte: [
                                { $ifNull: ["$reservedStock", 0] },
                                item.quantity,
                            ],
                        },
                    },
                    {
                        $inc: {
                            stock: -item.quantity,
                            reservedStock: -item.quantity,
                        },
                        $set: {
                            updatedAt: now,
                        },
                    },
                    { session },
                );

                if (stockUpdate.modifiedCount !== 1) {
                    throw new Error(
                        `STOCK_DEDUCTION_FAILED: ${item.productId.toString()}`,
                    );
                }
            }

            // Clear customer's cart after successful payment.
            await carts.deleteOne(
                { userId: order.userId },
                { session },
            );
        });
    } finally {
        await session.endSession();
    }
};

// ============================================
// Get Order By ID
// ============================================

export const getOrderById = async (
    orderId: ObjectId,
    userId: string,
): Promise<Order | null> => {
    const orders = getDatabase().collection<Order>("orders");

    const order = await orders.findOne({
        _id: orderId,
        userId,
    });

    return order;
};

// ============================================
// Get Order By Stripe Session ID
// ============================================

export const getOrderByStripeSessionId = async (
    sessionId: string,
    userId: string,
): Promise<Order | null> => {
    const orders = getDatabase().collection<Order>("orders");

    const order = await orders.findOne({
        "payment.stripeSessionId": sessionId,
        userId,
    });

    return order;
};

// ============================================
// Get My Orders (Store-wise Customer Order History)
// ============================================

export const getMyOrders = async (
    userId: string,
    page: number,
    limit: number,
) => {
    const orders = getDatabase().collection<Order>("orders");

    const skip = (page - 1) * limit;

    const result = await orders.aggregate<{
        storeOrders: Array<
            StoreOrder & {
                parentOrderId: ObjectId;
                orderNumber: string;
                payment: Order["payment"];
                deliveryAddress: Order["deliveryAddress"];
                orderCreatedAt: Date;
            }
        >;
        stats: {
            total: number;
            pending: number;
            cancelled: number;
            delivered: number;
        }[];
    }>([
        {
            $match: { userId },
        },
        {
            $unwind: "$storeOrders",
        },
        {
            $project: {
                _id: 0,
                storeOrder: {
                    $mergeObjects: [
                        "$storeOrders",
                        {
                            parentOrderId: "$_id",
                            orderNumber: "$orderNumber",
                            payment: "$payment",
                            deliveryAddress: "$deliveryAddress",
                            orderCreatedAt: "$createdAt",
                        },
                    ],
                },
                status: "$storeOrders.status",
            },
        },
        {
            $facet: {
                storeOrders: [
                    {
                        $sort: {
                            "storeOrder.createdAt": -1,
                            "storeOrder._id": -1,
                        },
                    },
                    {
                        $skip: skip,
                    },
                    {
                        $limit: limit,
                    },
                    {
                        $replaceRoot: {
                            newRoot: "$storeOrder",
                        },
                    },
                ],
                stats: [
                    {
                        $group: {
                            _id: null,
                            total: { $sum: 1 },
                            pending: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "PENDING"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            cancelled: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "CANCELLED"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            delivered: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "DELIVERED"] },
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
                            total: 1,
                            pending: 1,
                            cancelled: 1,
                            delivered: 1,
                        },
                    },
                ],
            },
        },
    ]).toArray();

    const data = result[0];

    const stats = data?.stats[0] ?? {
        total: 0,
        pending: 0,
        cancelled: 0,
        delivered: 0,
    };

    const totalStoreOrders = stats.total;

    return {
        storeOrders: data?.storeOrders ?? [],
        stats,
        pagination: {
            currentPage: page,
            limit,
            totalStoreOrders,
            totalPages: Math.ceil(totalStoreOrders / limit),
            hasNextPage: page * limit < totalStoreOrders,
            hasPreviousPage: page > 1,
        },
    };
};

// ============================================
// Update Store Order Status (Store Manager)
// ============================================

export const updateStoreOrderStatus = async (
    storeOrderId: ObjectId,
    managerId: string,
    nextStatus: "PROCESSING" | "SHIPPED" | "DELIVERED",
): Promise<void> => {
    const orders = getDatabase().collection<Order>("orders");

    const session = client.startSession();

    try {
        await session.withTransaction(async () => {
            // 1. Find Store Order belonging to this Manager.
            const order = await orders.findOne(
                {
                    storeOrders: {
                        $elemMatch: {
                            _id: storeOrderId,
                            managerId,
                        },
                    },
                },
                { session },
            );

            if (!order || !order._id) {
                throw new Error("STORE_ORDER_NOT_FOUND");
            }

            // 2. Payment must be successful.
            if (order.payment.status !== "PAID") {
                throw new Error("ORDER_PAYMENT_NOT_COMPLETED");
            }

            // 3. Find the specific child order.
            const storeOrder = order.storeOrders.find(
                (item) =>
                    item._id.equals(storeOrderId) &&
                    item.managerId === managerId,
            );

            if (!storeOrder) {
                throw new Error("STORE_ORDER_NOT_FOUND");
            }

            // 4. Validate status transition.
            const allowedTransitions: Record<string, string> = {
                PENDING: "PROCESSING",
                PROCESSING: "SHIPPED",
                SHIPPED: "DELIVERED",
            };

            if (
                allowedTransitions[storeOrder.status] !== nextStatus
            ) {
                throw new Error("INVALID_STATUS_TRANSITION");
            }

            const now = new Date();

            // 5. Calculate updated child statuses.
            const updatedStoreOrders = order.storeOrders.map(
                (item) =>
                    item._id.equals(storeOrderId)
                        ? {
                            ...item,
                            status: nextStatus,
                            updatedAt: now,
                        }
                        : item,
            );

            // 6. Calculate parent order status.
            const statuses = updatedStoreOrders.map(
                (item) => item.status,
            );

            let parentStatus: Order["status"];

            if (statuses.every((status) => status === "DELIVERED")) {
                parentStatus = "DELIVERED";
            } else if (
                statuses.every((status) => status === "CANCELLED")
            ) {
                parentStatus = "CANCELLED";
            } else if (statuses.includes("PROCESSING")) {
                parentStatus = "PROCESSING";
            } else if (statuses.includes("SHIPPED")) {
                parentStatus = "SHIPPED";
            } else {
                parentStatus = "PENDING";
            }

            // 7. Update child order and parent status.
            const result = await orders.updateOne(
                {
                    _id: order._id,
                    payment: { $exists: true },
                    "payment.status": "PAID",
                    storeOrders: {
                        $elemMatch: {
                            _id: storeOrderId,
                            managerId,
                            status: storeOrder.status,
                        },
                    },
                },
                {
                    $set: {
                        "storeOrders.$[child].status": nextStatus,
                        "storeOrders.$[child].updatedAt": now,
                        status: parentStatus,
                        updatedAt: now,
                    },
                },
                {
                    arrayFilters: [
                        {
                            "child._id": storeOrderId,
                            "child.managerId": managerId,
                            "child.status": storeOrder.status,
                        },
                    ],
                    session,
                },
            );

            if (result.modifiedCount !== 1) {
                throw new Error("STORE_ORDER_STATUS_UPDATE_FAILED");
            }
        });
    } finally {
        await session.endSession();
    }
};

// ============================================
// Get Store Manager Orders
// ============================================

export const getManagerOrders = async (
    managerId: string,
    page: number,
    limit: number,
) => {
    const orders = getDatabase().collection<Order>("orders");

    const skip = (page - 1) * limit;

    const result = await orders.aggregate<{
        storeOrders: Array<
            StoreOrder & {
                parentOrderId: ObjectId;
                orderNumber: string;
                payment: Order["payment"];
                deliveryAddress: Order["deliveryAddress"];
                orderCreatedAt: Date;
            }
        >;
        stats: {
            total: number;
            pending: number;
            processing: number;
            shipped: number;
            delivered: number;
        }[];
    }>([
        { $unwind: "$storeOrders" },
        {
            $match: {
                "storeOrders.managerId": managerId,
            },
        },
        {
            $project: {
                _id: 0,
                storeOrder: {
                    $mergeObjects: [
                        "$storeOrders",
                        {
                            parentOrderId: "$_id",
                            orderNumber: "$orderNumber",
                            payment: "$payment",
                            deliveryAddress: "$deliveryAddress",
                            orderCreatedAt: "$createdAt",
                        },
                    ],
                },
                status: "$storeOrders.status",
            },
        },
        {
            $facet: {
                storeOrders: [
                    {
                        $sort: {
                            "storeOrder.createdAt": -1,
                        },
                    },
                    { $skip: skip },
                    { $limit: limit },
                    {
                        $replaceRoot: {
                            newRoot: "$storeOrder",
                        },
                    },
                ],
                stats: [
                    {
                        $group: {
                            _id: null,
                            total: { $sum: 1 },
                            pending: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "PENDING"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            processing: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "PROCESSING"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            shipped: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "SHIPPED"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            delivered: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "DELIVERED"] },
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
                            total: 1,
                            pending: 1,
                            processing: 1,
                            shipped: 1,
                            delivered: 1,
                        },
                    },
                ],
            },
        },
    ]).toArray();

    const data = result[0];

    const stats = data?.stats[0] ?? {
        total: 0,
        pending: 0,
        processing: 0,
        shipped: 0,
        delivered: 0,
    };

    return {
        storeOrders: data?.storeOrders ?? [],
        stats,
        pagination: {
            currentPage: page,
            limit,
            totalStoreOrders: stats.total,
            totalPages: Math.ceil(stats.total / limit),
            hasNextPage: page * limit < stats.total,
            hasPreviousPage: page > 1,
        },
    };
};
