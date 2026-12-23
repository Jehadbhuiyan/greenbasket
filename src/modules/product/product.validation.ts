
import { z } from "zod";

const productUnits = [
    "KG",
    "GRAM",
    "LITER",
    "ML",
    "PIECE",
    "PACK",
    "DOZEN",
] as const;

// Base schema — এখানে কোনো refinement নেই
const productBaseSchema = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().min(10).max(1000),
    price: z.coerce.number().positive(),
    discountPrice: z.union([
        z.coerce.number().positive(),
        z.null(),
    ]).optional(),
    image: z.string().url(),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    stock: z.coerce.number().int().min(0),
    unit: z.enum(productUnits),
});

// Create product validation
export const createProductSchema = productBaseSchema.refine(
    (data) =>
        data.discountPrice == null ||
        data.discountPrice < data.price,
    {
        message: "Discount price must be lower than regular price",
        path: ["discountPrice"],
    },
);

// Update product validation
export const updateProductSchema = productBaseSchema
    .partial()
    .refine(
        (data) => Object.keys(data).length > 0,
        {
            message: "At least one field is required for update",
        },
    )
    .refine(
        (data) =>
            data.price === undefined ||
            data.discountPrice == null ||
            data.discountPrice < data.price,
        {
            message: "Discount price must be lower than regular price when both are provided",
            path: ["discountPrice"],
        },
    );
