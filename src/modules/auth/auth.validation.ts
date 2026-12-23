
import { z } from "zod";

// ============================================
// Register Schema
// ============================================

export const registerSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Name must be at least 2 characters"),

        email: z
            .string()
            .trim()
            .email("Please enter a valid email address")
            .transform((value) => value.toLowerCase()),

        password: z
            .string()
            .min(6, "Password must be at least 6 characters")
            .regex(/[A-Z]/, "Password must contain an uppercase letter")
            .regex(/[a-z]/, "Password must contain a lowercase letter"),

        confirmPassword: z
            .string()
            .min(1, "Please confirm your password"),

        role: z.enum(["CUSTOMER", "STORE_MANAGER"]),

        // Profile image URL from ImgBB
        image: z
            .string()
            .url("Invalid profile image URL")
            .optional(),

        storeName: z.string().optional(),
        phone: z.string().optional(),
        location: z.string().optional(),
    })
    .refine(
        (data) => data.password === data.confirmPassword,
        {
            message: "Passwords do not match",
            path: ["confirmPassword"],
        },
    )
    .superRefine((data, ctx) => {
        if (data.role === "STORE_MANAGER") {
            if (!data.storeName?.trim()) {
                ctx.addIssue({
                    code: "custom",
                    message: "Store name is required",
                    path: ["storeName"],
                });
            }

            if (!data.phone?.trim()) {
                ctx.addIssue({
                    code: "custom",
                    message: "Phone number is required",
                    path: ["phone"],
                });
            }

            if (!data.location?.trim()) {
                ctx.addIssue({
                    code: "custom",
                    message: "Store location is required",
                    path: ["location"],
                });
            }
        }
    });

// ============================================
// Login Schema
// ============================================

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .email("Please enter a valid email address")
        .transform((value) => value.toLowerCase()),

    password: z
        .string()
        .min(1, "Password is required"),
});

// ============================================
// Update Profile Schema
// ============================================

export const updateProfileSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Name must be at least 2 characters")
            .max(50, "Name cannot exceed 50 characters")
            .optional(),

        phone: z
            .string()
            .trim()
            .min(10, "Phone number must be at least 10 characters")
            .max(15, "Phone number cannot exceed 15 characters")
            .optional(),

        image: z.string().optional(),
    })
    .refine(
        (data) =>
            data.name !== undefined ||
            data.phone !== undefined ||
            data.image !== undefined,
        {
            message: "At least one field is required",
        },
    );

// ============================================
// Types
// ============================================

export type LoginInput = z.infer<typeof loginSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
