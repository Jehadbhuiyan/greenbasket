
import { z } from "zod";

export const addToCartSchema = z.object({
    productId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid product ID."),
    quantity: z.coerce
        .number()
        .int()
        .min(1, "Quantity must be at least 1."),
});

export const updateCartItemSchema = z.object({
    quantity: z.coerce
        .number()
        .int()
        .min(1, "Quantity must be at least 1."),
});
