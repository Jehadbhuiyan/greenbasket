import { z } from "zod";

// ============================================
// Delivery Address Validation
// ============================================

const deliveryAddressSchema = z.object({
    fullName: z
        .string()
        .trim()
        .min(2, "Name must be at least 2 characters"),

    phone: z
        .string()
        .trim()
        .min(10, "Valid phone number is required"),

    city: z
        .string()
        .trim()
        .min(2, "City is required"),

    area: z
        .string()
        .trim()
        .min(2, "Area is required"),

    address: z
        .string()
        .trim()
        .min(5, "Full address is required"),

    note: z.string().optional(),
});

// ============================================
// Coupon Validation
// ============================================

const orderCouponSchema = z.object({
    storeId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid store ID"),

    code: z
        .string()
        .trim()
        .min(3)
        .max(30)
        .transform((value) => value.toUpperCase()),
});

// ============================================
// Create Order Validation
// ============================================

export const createOrderSchema = z.object({
    body: z.object({
        deliveryAddress: deliveryAddressSchema,

        paymentMethod: z.literal("STRIPE"),

        coupons: z
            .array(orderCouponSchema)
            .optional()
            .default([]),
    }),
});

// ============================================
// Type Export
// ============================================

export type CreateOrderInput = z.infer<
    typeof createOrderSchema
>["body"];