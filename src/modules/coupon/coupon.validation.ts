
import { z } from "zod";

const objectIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid product ID");

// Common Coupon Fields
const couponFields = z.object({
    code: z.string()
        .trim()
        .min(3)
        .max(30)
        .regex(/^[A-Za-z0-9_-]+$/)
        .transform((value) => value.toUpperCase()),

    discountType: z.enum(["PERCENTAGE", "FIXED"]),

    discountValue: z.number().positive(),

    minOrderAmount: z.number().min(0).default(0),

    maxDiscount: z.number().positive().nullable().optional(),

    startDate: z.coerce.date(),

    expiryDate: z.coerce.date(),

    usageLimit: z.number().int().positive(),

    scope: z.enum(["ALL_PRODUCTS", "SELECTED_PRODUCTS"])
        .default("ALL_PRODUCTS"),

    productIds: z.array(objectIdSchema).optional().default([]),

    status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

// Shared Validation Rules
const validateCouponRules = (
    data: {
        discountType?: "PERCENTAGE" | "FIXED" | undefined;
        discountValue?: number | undefined;
        maxDiscount?: number | null | undefined;
        startDate?: Date | undefined;
        expiryDate?: Date | undefined;
        scope?: "ALL_PRODUCTS" | "SELECTED_PRODUCTS" | undefined;
        productIds?: string[] | undefined;
    },
    ctx: z.RefinementCtx,
) => {
    if (
        data.discountType === "PERCENTAGE" &&
        data.discountValue !== undefined &&
        data.discountValue > 100
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["discountValue"],
            message: "Percentage discount cannot exceed 100%",
        });
    }

    if (
        data.discountType === "FIXED" &&
        data.maxDiscount != null
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["maxDiscount"],
            message: "Maximum discount is only applicable to percentage coupons",
        });
    }

    if (
        data.startDate &&
        data.expiryDate &&
        data.expiryDate <= data.startDate
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["expiryDate"],
            message: "Expiry date must be after start date",
        });
    }

    if (
        data.scope === "SELECTED_PRODUCTS" &&
        (!data.productIds || data.productIds.length === 0)
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["productIds"],
            message: "Select at least one product",
        });
    }

    if (
        data.scope === "ALL_PRODUCTS" &&
        data.productIds &&
        data.productIds.length > 0
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["productIds"],
            message: "Product IDs are not allowed for all-products coupons",
        });
    }
};

// Create Coupon
export const createCouponSchema = couponFields.superRefine(
    validateCouponRules,
);

// Update Coupon
export const updateCouponSchema = couponFields
    .partial()
    .superRefine(validateCouponRules);

export type CreateCouponInput = z.infer<typeof createCouponSchema>;

export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;


// Validate Coupon Schema

export const validateCouponSchema = z.object({
    code: z
        .string()
        .trim()
        .min(3)
        .max(30)
        .transform((value) => value.toUpperCase()),

    storeId: objectIdSchema,

    items: z
        .array(
            z.object({
                productId: objectIdSchema,
                quantity: z.number().int().positive(),
            }),
        )
        .min(1, "At least one product is required"),
}).superRefine((data, ctx) => {
    const productIds = data.items.map(
        (item) => item.productId,
    );

    if (new Set(productIds).size !== productIds.length) {
        ctx.addIssue({
            code: "custom",
            path: ["items"],
            message: "Duplicate products are not allowed",
        });
    }
});

export type ValidateCouponInput = z.infer<
    typeof validateCouponSchema
>;
