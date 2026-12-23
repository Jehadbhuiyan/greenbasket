
import type { ObjectId } from "mongodb";

// ============================================
// Order Status
// ============================================

export type OrderStatus =
    | "PENDING"
    | "CONFIRMED"
    | "PROCESSING"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED";
// ============================================
// Payment Information
// ============================================

export type PaymentMethod = "STRIPE";

export type PaymentStatus =
    | "PENDING"
    | "PAID"
    | "FAILED"
    | "CANCELLED"
    | "REFUNDED";

export interface OrderPayment {
    method: PaymentMethod;
    status: PaymentStatus;

    // Stripe information
    stripeSessionId?: string;
    paymentIntentId?: string;

    transactionId?: string;

    paidAt?: Date;
    failedAt?: Date;
    cancelledAt?: Date;

    failureReason?: string;
}

// ============================================
// Delivery Information
// ============================================

export interface DeliveryAddress {
    fullName: string;
    phone: string;
    city: string;
    area: string;
    address: string;
    note?: string;
}

// ============================================
// Ordered Product Snapshot
// ============================================

export interface OrderItem {
    productId: ObjectId;
    name: string;
    image: string;
    unit: string;

    price: number;
    quantity: number;
    subtotal: number;

    storeId: ObjectId;
}

// ============================================
// Applied Coupon Information
// ============================================

export interface AppliedCoupon {
    couponId: ObjectId;
    code: string;

    discountType: "PERCENTAGE" | "FIXED";
    discountValue: number;
    discountAmount: number;
}

// ============================================
// Store Order (Child Order)
// ============================================

export interface StoreOrder {
    _id: ObjectId;

    storeId: ObjectId;
    storeName: string;
    managerId: string;

    items: OrderItem[];

    subtotal: number;
    discount: number;
    deliveryCharge: number;
    total: number;

    coupon?: AppliedCoupon;

    status: OrderStatus;

    createdAt: Date;
    updatedAt: Date;
}

// ============================================
// Main Order (Parent Order)
// ============================================

export interface Order {
    _id?: ObjectId;

    orderNumber: string;
    userId: string;

    items: OrderItem[];
    storeOrders: StoreOrder[];

    deliveryAddress: DeliveryAddress;

    payment: OrderPayment;

    subtotal: number;
    discount: number;
    deliveryCharge: number;
    total: number;

    status: OrderStatus;

    // Stock reservation expiration
    reservationExpiresAt?: Date;
    reservationReleasedAt?: Date;

    createdAt: Date;
    updatedAt: Date;
}
