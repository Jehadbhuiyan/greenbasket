
import type { Request, Response } from "express";
import { isAPIError } from "better-auth/api";
import { ObjectId } from "mongodb";

import { auth } from "../../config/auth.js";
import { getDatabase } from "../../config/database.js";
import { env } from "../../config/env.js";

import {
    loginSchema,
    registerSchema,
    updateProfileSchema,
} from "./auth.validation.js";

// ============================================
// ImgBB Types
// ============================================

interface ImgBBResponse {
    success: boolean;
    data?: {
        url: string;
        display_url: string;
    };
    error?: {
        message: string;
    };
}

// ============================================
// Upload Image to ImgBB
// ============================================

const uploadToImgBB = async (
    file: Express.Multer.File,
): Promise<string> => {
    const formData = new FormData();

    const imageBlob = new Blob(
        [new Uint8Array(file.buffer)],
        { type: file.mimetype },
    );

    formData.append("image", imageBlob, file.originalname);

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

    if (!response.ok || !result.success || !result.data?.url) {
        throw new Error(
            result.error?.message || "Image upload failed.",
        );
    }

    return result.data.url;
};

// ============================================
// Register User
// ============================================

export const registerUser = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues,
            });
            return;
        }

        const {
            name,
            email,
            password,
            role,
            storeName,
            phone,
            location,
            image,
        } = validation.data;

        // ========================================
        // Profile Image
        // ========================================

        // Frontend normally uploads the image to ImgBB
        // and sends the resulting URL.
        let imageUrl: string | undefined = image || undefined;

        // Fallback: support direct multipart file upload
        if (req.file) {
            try {
                imageUrl = await uploadToImgBB(req.file);
            } catch (error) {
                console.error("ImgBB upload error:", error);

                res.status(502).json({
                    success: false,
                    message: "Failed to upload profile image.",
                });
                return;
            }
        }

        // ========================================
        // Create Account Using Better Auth
        // ========================================

        const { headers, response } = await auth.api.signUpEmail({
            body: {
                name,
                email,
                password,
            },
            returnHeaders: true,
        });

        const user = response.user;
        const database = getDatabase();

        // ========================================
        // Update User Information
        // ========================================

        const userUpdateData: Record<string, unknown> = {
            status: "ACTIVE",
            updatedAt: new Date(),
        };

        if (role === "STORE_MANAGER") {
            userUpdateData.role = "STORE_MANAGER";
        }

        if (imageUrl) {
            userUpdateData.image = imageUrl;
        }

        const userUpdate = await database.collection("user").updateOne(
            {
                _id: new ObjectId(user.id),
            },
            {
                $set: userUpdateData,
            },
        );

        if (userUpdate.matchedCount !== 1) {
            throw new Error("Failed to update user information.");
        }

        // ========================================
        // Create Store Manager Store
        // ========================================

        if (role === "STORE_MANAGER") {
            await database.collection("stores").insertOne({
                managerId: user.id,
                storeName: storeName!.trim(),
                phone: phone!.trim(),
                location: location!.trim(),
                image: imageUrl || "",
                status: "ACTIVE",
                createdAt: new Date(),
                updatedAt: new Date(),
            });
        }

        // ========================================
        // Forward Session Cookies
        // ========================================

        const cookies = headers.getSetCookie();

        if (cookies.length > 0) {
            res.setHeader("Set-Cookie", cookies);
        }

        // ========================================
        // Registration Response
        // ========================================

        res.status(201).json({
            success: true,
            message: "Registration successful",
            data: {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role,
                    status: "ACTIVE",
                    image: imageUrl || null,
                },
            },
        });
    } catch (error) {
        console.error("Registration error:", error);

        if (isAPIError(error)) {
            const statusCode =
                typeof error.status === "number"
                    ? error.status
                    : Number(error.status) || 500;

            res.status(statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }

        res.status(500).json({
            success: false,
            message: "Something went wrong during registration",
        });
    }
};

// ============================================
// Login User
// ============================================

export const loginUser = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = loginSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues,
            });
            return;
        }

        const { email, password } = validation.data;

        // Check account status before login
        const database = getDatabase();

        const existingUser = await database.collection("user").findOne(
            { email },
            {
                projection: {
                    status: 1,
                },
            },
        );

        if (existingUser?.status === "BLOCKED") {
            res.status(403).json({
                success: false,
                message:
                    "Your account has been blocked. Please contact the administrator.",
            });
            return;
        }

        // Login using Better Auth
        const { headers, response } = await auth.api.signInEmail({
            body: {
                email,
                password,
            },
            returnHeaders: true,
        });

        // Forward session cookies
        const cookies = headers.getSetCookie();

        if (cookies.length > 0) {
            res.setHeader("Set-Cookie", cookies);
        }

        res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                user: {
                    id: response.user.id,
                    name: response.user.name,
                    email: response.user.email,
                    role: response.user.role,
                },
            },
        });
    } catch (error) {
        console.error("Login error:", error);

        if (isAPIError(error)) {
            const statusCode =
                typeof error.status === "number"
                    ? error.status
                    : Number(error.status) || 500;

            res.status(statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }

        res.status(500).json({
            success: false,
            message: "Something went wrong during login",
        });
    }
};

// ============================================
// Update User Profile
// ============================================

export const updateUserProfile = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const validation = updateProfileSchema.safeParse({
            ...req.body,
            ...(req.file ? { image: "uploaded" } : {}),
        });

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues,
            });
            return;
        }

        const { name, phone } = validation.data;

        const database = getDatabase();
        const userId = req.user.id;

        if (!ObjectId.isValid(userId)) {
            res.status(400).json({
                success: false,
                message: "Invalid user ID.",
            });
            return;
        }

        const userObjectId = new ObjectId(userId);

        const updateData: Record<string, unknown> = {
            updatedAt: new Date(),
        };

        if (name !== undefined) {
            updateData.name = name;
        }

        if (phone !== undefined) {
            updateData.phone = phone;
        }

        // Upload profile image
        let imageUrl: string | undefined;

        if (req.file) {
            try {
                imageUrl = await uploadToImgBB(req.file);
                updateData.image = imageUrl;
            } catch (error) {
                console.error("Profile image upload error:", error);

                res.status(502).json({
                    success: false,
                    message: "Failed to upload profile image.",
                });
                return;
            }
        }

        // Update user
        const updateResult = await database.collection("user").updateOne(
            {
                _id: userObjectId,
            },
            {
                $set: updateData,
            },
        );

        if (updateResult.matchedCount === 0) {
            res.status(404).json({
                success: false,
                message: "User not found.",
            });
            return;
        }

        // Sync Store Manager phone
        if (phone !== undefined && req.user.role === "STORE_MANAGER") {
            await database.collection("stores").updateOne(
                {
                    managerId: userId,
                },
                {
                    $set: {
                        phone,
                        updatedAt: new Date(),
                    },
                },
            );
        }

        // Get updated user
        const updatedUser = await database.collection("user").findOne(
            {
                _id: userObjectId,
            },
            {
                projection: {
                    password: 0,
                },
            },
        );

        if (!updatedUser) {
            res.status(404).json({
                success: false,
                message: "User not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            data: {
                user: {
                    id: updatedUser._id.toString(),
                    name: updatedUser.name,
                    email: updatedUser.email,
                    phone: updatedUser.phone || null,
                    image: updatedUser.image || null,
                    role: updatedUser.role,
                    status: updatedUser.status || "ACTIVE",
                },
                imageUrl: updatedUser.image || null,
            },
        });
    } catch (error) {
        console.error("Profile update error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update profile.",
        });
    }
};
