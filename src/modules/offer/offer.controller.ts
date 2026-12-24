import type { Request, Response } from "express";

import {
    createOffer,
    deleteOffer,
    getActiveOffer,
} from "./offer.service.js";

import { env } from "../../config/env.js";

interface ImgBBResponse {
    success?: boolean;
    data?: {
        url: string;
        display_url: string;
        delete_url: string;
    };
    error?: {
        message: string;
    };
}

// Create offer
export const createOfferController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                message: "Please select an offer image.",
            });
            return;
        }

        const base64Image = req.file.buffer.toString("base64");

        const formData = new FormData();

        formData.append("image", base64Image);
        formData.append("name", req.file.originalname);

        const response = await fetch(
            `https://api.imgbb.com/1/upload?key=${encodeURIComponent(
                env.IMAGEBB_API_KEY,
            )}`,
            {
                method: "POST",
                body: formData,
            },
        );

        const result = (await response.json()) as ImgBBResponse;

        if (!response.ok || !result.success || !result.data) {
            res.status(502).json({
                success: false,
                message:
                    result.error?.message ||
                    "Offer image upload failed.",
            });
            return;
        }

        const offer = await createOffer({
            imageUrl: result.data.url,
            displayUrl: result.data.display_url,
            deleteUrl: result.data.delete_url,
        });

        res.status(201).json({
            success: true,
            message: "Offer created successfully.",
            data: offer,
        });
    } catch (error) {
        console.error("Create offer error:", error);

        res.status(400).json({
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to create offer.",
        });
    }
};

// Get active offer
export const getActiveOfferController = async (
    _req: Request,
    res: Response,
): Promise<void> => {
    try {
        const offer = await getActiveOffer();

        res.status(200).json({
            success: true,
            message: "Offer retrieved successfully.",
            data: offer,
        });
    } catch (error) {
        console.error("Get offer error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve offer.",
        });
    }
};

// Delete offer
export const deleteOfferController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const id = req.params.id;

        if (typeof id !== "string") {
            res.status(400).json({
                success: false,
                message: "Offer ID is required.",
            });
            return;
        }

        const deleted = await deleteOffer(id);

        if (!deleted) {
            res.status(404).json({
                success: false,
                message: "Offer not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Offer deleted successfully.",
        });
    } catch (error) {
        console.error("Delete offer error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete offer.",
        });
    }
};