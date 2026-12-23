
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";

import type { Coupon } from "../coupon/coupon.interface.js";
import type {
    CreateCouponInput,
    UpdateCouponInput,
} from "../coupon/coupon.validation.js";

// ============================================
// Create Global Coupon (Admin)
// ============================================

export const createAdminCoupon = async (
    payload: CreateCouponInput,
) => {
    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const existingCoupon = await couponsCollection.findOne({
        code: payload.code,
        createdBy: "ADMIN",
    });

    if (existingCoupon) {
        throw new Error(
            "An admin coupon with this code already exists",
        );
    }

    if (
        payload.scope !== "ALL_PRODUCTS" ||
        (payload.productIds?.length ?? 0) > 0
    ) {
        throw new Error(
            "Admin coupons must apply to all products",
        );
    }

    const now = new Date();

    const coupon: Coupon = {
        code: payload.code,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        minOrderAmount: payload.minOrderAmount,
        maxDiscount: payload.maxDiscount ?? null,

        startDate: payload.startDate,
        expiryDate: payload.expiryDate,

        usageLimit: payload.usageLimit,
        usedCount: 0,

        scope: "ALL_PRODUCTS",
        productIds: [],

        createdBy: "ADMIN",
        status: payload.status,

        createdAt: now,
        updatedAt: now,
    };

    const result = await couponsCollection.insertOne(coupon);

    return {
        ...coupon,
        _id: result.insertedId,
    };
};

// ============================================
// Get All Admin Coupons
// ============================================

export const getAdminCoupons = async (
    page = 1,
    limit = 10,
    search = "",
    status?: "ACTIVE" | "INACTIVE",
) => {
    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(
        100,
        Math.max(1, Math.floor(limit)),
    );

    const filter: Record<string, unknown> = {
        createdBy: "ADMIN",
    };

    if (search.trim()) {
        filter.code = {
            $regex: search.trim(),
            $options: "i",
        };
    }

    if (status) {
        filter.status = status;
    }

    const skip = (safePage - 1) * safeLimit;

    const [coupons, total] = await Promise.all([
        couponsCollection
            .find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(safeLimit)
            .toArray(),

        couponsCollection.countDocuments(filter),
    ]);

    return {
        coupons,
        pagination: {
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
            hasNextPage: safePage * safeLimit < total,
            hasPrevPage: safePage > 1,
        },
    };
};

// ============================================
// Get Single Admin Coupon
// ============================================

export const getAdminCouponById = async (id: string) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    return database.collection<Coupon>("coupons").findOne({
        _id: new ObjectId(id),
        createdBy: "ADMIN",
    });
};

// ============================================
// Update Admin Coupon
// ============================================

export const updateAdminCoupon = async (
    id: string,
    payload: UpdateCouponInput,
) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const existingCoupon = await couponsCollection.findOne({
        _id: new ObjectId(id),
        createdBy: "ADMIN",
    });

    if (!existingCoupon) {
        return null;
    }

    if (existingCoupon.usedCount > 0) {
        const protectedFields = [
            "discountType",
            "discountValue",
            "minOrderAmount",
            "maxDiscount",
            "scope",
            "productIds",
        ] as const;

        const changesProtectedFields = protectedFields.some(
            (field) =>
                Object.prototype.hasOwnProperty.call(
                    payload,
                    field,
                ),
        );

        if (changesProtectedFields) {
            throw new Error(
                "Discount rules cannot be changed after coupon usage has started",
            );
        }
    }

    if (
        payload.scope !== undefined &&
        payload.scope !== "ALL_PRODUCTS"
    ) {
        throw new Error(
            "Admin coupons must apply to all products",
        );
    }

    if (
        payload.productIds !== undefined &&
        payload.productIds.length > 0
    ) {
        throw new Error(
            "Admin coupons cannot target selected products",
        );
    }

    if (payload.code) {
        const duplicateCoupon = await couponsCollection.findOne({
            _id: { $ne: new ObjectId(id) },
            code: payload.code,
            createdBy: "ADMIN",
        });

        if (duplicateCoupon) {
            throw new Error(
                "Another admin coupon with this code already exists",
            );
        }
    }

    const updatedData: Partial<Coupon> = {
        updatedAt: new Date(),
    };

    if (payload.code !== undefined) {
        updatedData.code = payload.code;
    }

    if (payload.discountType !== undefined) {
        updatedData.discountType = payload.discountType;
    }

    if (payload.discountValue !== undefined) {
        updatedData.discountValue = payload.discountValue;
    }

    if (payload.minOrderAmount !== undefined) {
        updatedData.minOrderAmount = payload.minOrderAmount;
    }

    if (payload.maxDiscount !== undefined) {
        updatedData.maxDiscount = payload.maxDiscount;
    }

    if (payload.startDate !== undefined) {
        updatedData.startDate = payload.startDate;
    }

    if (payload.expiryDate !== undefined) {
        updatedData.expiryDate = payload.expiryDate;
    }

    if (payload.usageLimit !== undefined) {
        if (payload.usageLimit < existingCoupon.usedCount) {
            throw new Error(
                "Usage limit cannot be less than the number of times the coupon has been used",
            );
        }

        updatedData.usageLimit = payload.usageLimit;
    }

    if (payload.status !== undefined) {
        updatedData.status = payload.status;
    }

    updatedData.scope = "ALL_PRODUCTS";
    updatedData.productIds = [];

    await couponsCollection.updateOne(
        {
            _id: new ObjectId(id),
            createdBy: "ADMIN",
        },
        {
            $set: updatedData,
        },
    );

    return getAdminCouponById(id);
};

// ============================================
// Delete Admin Coupon
// ============================================

export const deleteAdminCoupon = async (id: string) => {
    if (!ObjectId.isValid(id)) {
        return false;
    }

    const database = getDatabase();

    const result = await database
        .collection<Coupon>("coupons")
        .deleteOne({
            _id: new ObjectId(id),
            createdBy: "ADMIN",
        });

    return result.deletedCount > 0;
};
