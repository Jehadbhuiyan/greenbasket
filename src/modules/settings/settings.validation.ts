
import { z } from "zod";

export const updateSettingsSchema = z
    .object({
        general: z
            .object({
                websiteName: z.string().trim().min(2).max(100),
                tagline: z.string().trim().max(200),
                currency: z.string().trim().min(1).max(10),
                logoUrl: z.union([
                    z.string().url(),
                    z.literal(""),
                ]),
            })
            .optional(),

        contact: z
            .object({
                email: z.string().trim().email(),
                phone: z.string().trim().min(6).max(20),
                address: z.string().trim().min(3).max(300),
            })
            .optional(),

        delivery: z
            .object({
                insideDhakaDeliveryCharge: z.number().min(0),
                outsideDhakaDeliveryCharge: z.number().min(0),
                freeDeliveryMinimum: z.number().min(0),
            })
            .optional(),
    })
    .refine(
        (data) =>
            data.general !== undefined ||
            data.contact !== undefined ||
            data.delivery !== undefined,
        {
            message: "At least one settings section is required",
        },
    );

export type UpdateSettingsInput = z.infer<
    typeof updateSettingsSchema
>;
