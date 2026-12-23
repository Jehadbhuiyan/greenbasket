
import type { Request, Response } from "express";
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
        code?: number;
    };
}

export const uploadImage = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                message: "Please select an image to upload.",
            });
            return;
        }

        // Convert image buffer to Base64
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
        console.log(result)

        if (!response.ok || !result.success || !result.data) {
            console.error("ImgBB Upload Failed:", {
                status: response.status,
                response: result,
            });

            res.status(502).json({
                success: false,
                message:
                    result.error?.message || "Image upload failed.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Image uploaded successfully.",
            data: {
                url: result.data.url,
                displayUrl: result.data.display_url,
                deleteUrl: result.data.delete_url,
            },
        });
    } catch (error) {
        console.error("Image upload error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to upload image.",
        });
    }
};
