
import { z } from "zod";

// ============================================
// Admin User List Query Validation
// ============================================

export const adminUserQuerySchema = z.object({
    search: z.string().trim().optional(),

    role: z
        .enum(["CUSTOMER", "STORE_MANAGER"])
        .optional(),

    status: z
        .enum(["ACTIVE", "BLOCKED"])
        .optional(),

    page: z.coerce
        .number()
        .int()
        .min(1)
        .default(1),

    limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .default(10),
});

export type AdminUserQuery = z.infer<
    typeof adminUserQuerySchema
>;

// ============================================
// Admin Update User Status Validation
// ============================================

export const updateAdminUserStatusSchema = z.object({
    status: z.enum(["ACTIVE", "BLOCKED"]),
});

export type UpdateAdminUserStatus = z.infer<
    typeof updateAdminUserStatusSchema
>;


// ============================================
// Admin Store List Query Validation
// ============================================

export const adminStoreQuerySchema = z.object({
    search: z.string().trim().optional(),

    page: z.coerce
        .number()
        .int()
        .min(1)
        .default(1),

    limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .default(10),
});

export type AdminStoreQuery = z.infer<
    typeof adminStoreQuerySchema
>;