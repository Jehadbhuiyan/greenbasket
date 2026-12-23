
import type { ObjectId } from "mongodb";

export type CouponDiscountType = "PERCENTAGE" | "FIXED";

export type CouponStatus = "ACTIVE" | "INACTIVE";

export type CouponScope = "ALL_PRODUCTS" | "SELECTED_PRODUCTS";

export type CouponCreatedBy = "ADMIN" | "STORE_MANAGER";

export interface Coupon {
    _id?: ObjectId;

    code: string;

    discountType: CouponDiscountType;
    discountValue: number;

    minOrderAmount: number;
    maxDiscount?: number | null;

    startDate: Date;
    expiryDate: Date;

    usageLimit: number;
    usedCount: number;

    scope: CouponScope;
    productIds?: ObjectId[];

    // Admin coupons are global.
    // Manager coupons belong to a specific store.
    storeId?: ObjectId;
    managerId?: string;

    createdBy: CouponCreatedBy;

    status: CouponStatus;

    createdAt: Date;
    updatedAt: Date;
}
