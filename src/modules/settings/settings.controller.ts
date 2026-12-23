
import type { Request, Response } from "express";

import { updateSettingsSchema } from "./settings.validation.js";

import {
    getSettings,
    updateSettings,
} from "./settings.service.js";

// Get Global Settings
export const getGlobalSettings = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const settings = await getSettings();

        res.status(200).json({
            success: true,
            message: "Global settings retrieved successfully",
            data: {
                settings,
            },
        });
    } catch (error) {
        console.error("Get Global Settings Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve global settings",
        });
    }
};

// Update Global Settings
export const updateGlobalSettings = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation =
            updateSettingsSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten(),
            });
            return;
        }

        const settings = await updateSettings(validation.data);

        res.status(200).json({
            success: true,
            message: "Global settings updated successfully",
            data: {
                settings,
            },
        });
    } catch (error) {
        console.error("Update Global Settings Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update global settings",
        });
    }
};
