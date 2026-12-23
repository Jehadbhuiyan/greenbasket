
import { z } from "zod";

export const createCategorySchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Category name must be at least 2 characters")
            .max(50, "Category name cannot exceed 50 characters"),

        description: z
            .string()
            .trim()
            .max(300, "Description cannot exceed 300 characters")
            .optional()
            .default(""),

        image: z
            .string()
            .trim()
            .url("Please provide a valid image URL")
            .optional()
            .default(""),
    })
    .strict();

export const updateCategorySchema = z
    .object({
        name: z.string().trim().min(2).max(50).optional(),

        description: z.string().trim().max(300).optional(),

        image: z.string().trim().url().optional(),

        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
    })
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        {
            message: "At least one field must be provided",
        },
    );

export type CreateCategoryInput = z.infer<
    typeof createCategorySchema
>;

export type UpdateCategoryInput = z.infer<
    typeof updateCategorySchema
>;
