
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";

import type { Coupon } from "./coupon.interface.js";
import type {
    CreateCouponInput,
    UpdateCouponInput,
    ValidateCouponInput,
} from "./coupon.validation.js";

// ============================================
// Get Manager's Store ID
// ============================================

const getManagerStoreId = async (managerId: string) => {
    const database = getDatabase();

    const store = await database.collection("stores").findOne({
        managerId,
    });

    if (!store) {
        throw new Error("Store not found for this manager");
    }

    return store._id as ObjectId;
};

// ============================================
// Validate Selected Products Ownership
// ============================================

const validateProducts = async (
    productIds: string[],
    storeId: ObjectId,
    managerId: string,
) => {
    if (!productIds.length) return;

    const database = getDatabase();

    const uniqueProductIds = [...new Set(productIds)];

    if (uniqueProductIds.length !== productIds.length) {
        throw new Error("Duplicate product IDs are not allowed");
    }

    const products = await database
        .collection("products")
        .find({
            _id: {
                $in: uniqueProductIds.map(
                    (id) => new ObjectId(id),
                ),
            },
            storeId,
            managerId,
        })
        .toArray();

    if (products.length !== uniqueProductIds.length) {
        throw new Error(
            "One or more products do not belong to your store",
        );
    }
};

// ============================================
// Create Coupon (Store Manager)
// ============================================

export const createCoupon = async (
    managerId: string,
    payload: CreateCouponInput,
) => {
    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const storeId = await getManagerStoreId(managerId);

    const existingCoupon = await couponsCollection.findOne({
        storeId,
        code: payload.code,
    });

    if (existingCoupon) {
        throw new Error(
            "A coupon with this code already exists in your store",
        );
    }

    const productIds = payload.productIds ?? [];

    // Manager coupons must target exactly one product.
    if (
        payload.scope !== "SELECTED_PRODUCTS" ||
        productIds.length !== 1
    ) {
        throw new Error(
            "Store Manager coupons must target exactly one product",
        );
    }

    await validateProducts(
        productIds,
        storeId,
        managerId,
    );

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

        scope: "SELECTED_PRODUCTS",

        productIds: productIds.map(
            (id) => new ObjectId(id),
        ),

        storeId,
        managerId,
        createdBy: "STORE_MANAGER",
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
// Get Manager's Coupons
// ============================================


// ============================================
// Get Manager's Coupons
// ============================================

export const getMyCoupons = async (
    managerId: string,
    page = 1,
    limit = 10,
) => {
    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const storeId = await getManagerStoreId(managerId);

    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(
        100,
        Math.max(1, Math.floor(limit)),
    );

    const skip = (safePage - 1) * safeLimit;

    const filter = {
        storeId,
        managerId,
        createdBy: "STORE_MANAGER" as const,
    };

    const [coupons, total] = await Promise.all([
        couponsCollection
            .find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(safeLimit)
            .toArray(),

        couponsCollection.countDocuments(filter),
    ]);

    // Collect all selected product IDs from coupons.
    const productIds = [
        ...new Set(
            coupons.flatMap((coupon) =>
                (coupon.productIds ?? []).map((id) =>
                    id.toString(),
                ),
            ),
        ),
    ];

    // Fetch selected product details.
    const products = productIds.length
        ? await database
            .collection("products")
            .find({
                _id: {
                    $in: productIds.map(
                        (id) => new ObjectId(id),
                    ),
                },
                storeId,
                managerId,
            })
            .project({
                name: 1,
                image: 1,
            })
            .toArray()
        : [];

    // Map products by their ID.
    const productMap = new Map(
        products.map((product) => [
            product._id.toString(),
            {
                _id: product._id.toString(),
                name: product.name,
                image: product.image,
            },
        ]),
    );

    // Attach product details to each coupon.
    const couponsWithProducts = coupons.map((coupon) => ({
        ...coupon,
        products: (coupon.productIds ?? [])
            .map((id) => productMap.get(id.toString()))
            .filter((product) => product !== undefined),
    }));

    return {
        coupons: couponsWithProducts,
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
// Get Single Coupon
// ============================================

export const getCouponById = async (
    id: string,
    managerId: string,
) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const storeId = await getManagerStoreId(managerId);

    return database.collection<Coupon>("coupons").findOne({
        _id: new ObjectId(id),
        storeId,
        managerId,
        createdBy: "STORE_MANAGER",
    });
};

// ============================================
// Update Coupon
// ============================================

export const updateCoupon = async (
    id: string,
    managerId: string,
    payload: UpdateCouponInput,
) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const storeId = await getManagerStoreId(managerId);

    const existingCoupon = await couponsCollection.findOne({
        _id: new ObjectId(id),
        storeId,
        managerId,
        createdBy: "STORE_MANAGER",
    });

    if (!existingCoupon) {
        return null;
    }

    // Protect discount rules after coupon usage starts.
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

    // Check duplicate coupon code inside the same store.
    if (payload.code) {
        const duplicateCoupon = await couponsCollection.findOne({
            _id: { $ne: new ObjectId(id) },
            storeId,
            code: payload.code,
        });

        if (duplicateCoupon) {
            throw new Error(
                "Another coupon with this code already exists",
            );
        }
    }

    const nextScope =
        payload.scope ?? existingCoupon.scope;

    const nextProductIds =
        payload.productIds ??
        (existingCoupon.productIds ?? []).map(
            (productId) => productId.toString(),
        );

    // Manager coupons must always target exactly one product.
    if (
        nextScope !== "SELECTED_PRODUCTS" ||
        nextProductIds.length !== 1
    ) {
        throw new Error(
            "Store Manager coupons must target exactly one product",
        );
    }

    await validateProducts(
        nextProductIds,
        storeId,
        managerId,
    );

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

    if (payload.productIds !== undefined) {
        updatedData.productIds = payload.productIds.map(
            (productId) => new ObjectId(productId),
        );
    }

    await couponsCollection.updateOne(
        {
            _id: new ObjectId(id),
            storeId,
            managerId,
            createdBy: "STORE_MANAGER",
        },
        {
            $set: updatedData,
        },
    );

    return getCouponById(id, managerId);
};

// ============================================
// Delete Coupon
// ============================================

export const deleteCoupon = async (
    id: string,
    managerId: string,
) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const storeId = await getManagerStoreId(managerId);

    const result = await database
        .collection<Coupon>("coupons")
        .deleteOne({
            _id: new ObjectId(id),
            storeId,
            managerId,
            createdBy: "STORE_MANAGER",
        });

    return result.deletedCount > 0;
};

// ============================================
// Get Available Coupons (Public)
// ============================================


export const getAvailableCoupons = async () => {
    const database = getDatabase();

    const couponsCollection =
        database.collection<Coupon>("coupons");

    const now = new Date();

    // Common conditions for available coupons
    const availableFilter = {
        status: "ACTIVE" as const,
        startDate: { $lte: now },
        expiryDate: { $gte: now },
        $expr: {
            $lt: ["$usedCount", "$usageLimit"],
        },
    };

    const projection = {
        code: 1,
        discountType: 1,
        discountValue: 1,
        minOrderAmount: 1,
        maxDiscount: 1,
        startDate: 1,
        expiryDate: 1,
        scope: 1,
        productIds: 1,
        storeId: 1,
        createdBy: 1,
    };

    // First, check available Admin coupons
    const adminCoupons = await couponsCollection
        .find({
            ...availableFilter,
            createdBy: "ADMIN",
        })
        .project(projection)
        .sort({ createdAt: -1 })
        .toArray();

    // If Admin coupons exist, show only Admin coupons
    if (adminCoupons.length > 0) {
        return adminCoupons;
    }

    // Otherwise, show available Store Manager coupons
    const managerCoupons = await couponsCollection
        .find({
            ...availableFilter,
            createdBy: "STORE_MANAGER",
        })
        .project(projection)
        .sort({ createdAt: -1 })
        .toArray();

    return managerCoupons;
};

// ============================================
// Validate Coupon for Checkout
// ============================================

export const validateCoupon = async (
    payload: ValidateCouponInput,
    storeIdInput?: string,
) => {
    const database = getDatabase();

    const now = new Date();

    // Validate optional store ID.
    if (
        storeIdInput !== undefined &&
        !ObjectId.isValid(storeIdInput)
    ) {
        throw new Error("Invalid store ID");
    }

    if (!ObjectId.isValid(payload.storeId)) {
        throw new Error("Invalid store ID");
    }

    const checkoutStoreId = new ObjectId(payload.storeId);

    // Manager coupon must belong to the checkout store.
    // Admin coupon is global and has no storeId.
    const coupon = await database
        .collection<Coupon>("coupons")
        .findOne({
            code: payload.code,
            status: "ACTIVE",
            startDate: { $lte: now },
            expiryDate: { $gte: now },
            $expr: {
                $lt: ["$usedCount", "$usageLimit"],
            },
            $or: [
                {
                    createdBy: "ADMIN",
                },
                {
                    createdBy: "STORE_MANAGER",
                    storeId: checkoutStoreId,
                },
            ],
        });

    if (!coupon) {
        throw new Error(
            "Invalid, expired, or unavailable coupon",
        );
    }

    // Get checkout products belonging to the requested store.
    const productIds = payload.items.map(
        (item) => new ObjectId(item.productId),
    );

    const products = await database
        .collection("products")
        .find({
            _id: { $in: productIds },
            storeId: checkoutStoreId,
            status: "ACTIVE",
        })
        .toArray();

    if (products.length !== payload.items.length) {
        throw new Error(
            "Some products do not belong to this store or are unavailable",
        );
    }

    const productMap = new Map(
        products.map((product) => [
            product._id.toString(),
            product,
        ]),
    );

    let storeSubtotal = 0;
    let eligibleSubtotal = 0;

    for (const item of payload.items) {
        const product = productMap.get(item.productId);

        if (!product) {
            throw new Error("Product not found");
        }

        const price =
            typeof product.discountPrice === "number" &&
                product.discountPrice > 0 &&
                product.discountPrice < product.price
                ? product.discountPrice
                : product.price;

        const itemTotal = price * item.quantity;

        storeSubtotal += itemTotal;

        const isEligible =
            coupon.createdBy === "ADMIN" ||
            coupon.scope === "ALL_PRODUCTS" ||
            (coupon.productIds ?? []).some(
                (id) => id.toString() === item.productId,
            );

        if (isEligible) {
            eligibleSubtotal += itemTotal;
        }
    }

    if (eligibleSubtotal <= 0) {
        throw new Error(
            "This coupon is not applicable to the selected products",
        );
    }

    if (storeSubtotal < coupon.minOrderAmount) {
        throw new Error(
            `Minimum order amount is ৳${coupon.minOrderAmount}`,
        );
    }

    let discountAmount = 0;

    if (coupon.discountType === "PERCENTAGE") {
        discountAmount =
            (eligibleSubtotal * coupon.discountValue) / 100;

        if (coupon.maxDiscount != null) {
            discountAmount = Math.min(
                discountAmount,
                coupon.maxDiscount,
            );
        }
    } else {
        discountAmount = Math.min(
            coupon.discountValue,
            eligibleSubtotal,
        );
    }

    // Keep monetary values to two decimal places.
    discountAmount = Number(discountAmount.toFixed(2));

    return {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        scope: coupon.scope,
        createdBy: coupon.createdBy,
        storeId: checkoutStoreId.toString(),
        storeSubtotal: Number(storeSubtotal.toFixed(2)),
        eligibleSubtotal: Number(eligibleSubtotal.toFixed(2)),
        discountAmount,
        finalSubtotal: Number(
            (storeSubtotal - discountAmount).toFixed(2),
        ),
        message: "Coupon applied successfully",
    };
};
