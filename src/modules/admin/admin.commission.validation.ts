
import { z } from "zod";

// ============================================
// Admin Commission Query Validation
// ============================================

export const adminCommissionQuerySchema = z.object({
    search: z.string().trim().optional(),

    storeId: z.string().trim().optional(),

    startDate: z.string().date().optional(),

    endDate: z.string().date().optional(),

    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),
}).refine(
    (data) => {
        if (data.startDate && data.endDate) {
            return data.startDate <= data.endDate;
        }

        return true;
    },
    {
        message: "Start date cannot be after end date",
        path: ["startDate"],
    },
);

export type AdminCommissionQuery = z.infer<
    typeof adminCommissionQuerySchema
>;
