
import { z } from "zod";

export const inventoryQuerySchema = z.object({
    search: z.string().trim().optional(),

    status: z
        .enum(["ALL", "IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"])
        .default("ALL"),

    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const updateStockSchema = z.object({
    stock: z.coerce.number().int().min(0, {
        message: "Stock cannot be negative.",
    }),
});

export type InventoryQueryInput = z.infer<
    typeof inventoryQuerySchema
>;

export type UpdateStockInput = z.infer<
    typeof updateStockSchema
>;
