
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import {
    addToCartSchema,
    updateCartItemSchema,
} from "./cart.validation.js";

import {
    addToCart,
    getMyCart,
    updateCartItem,
    removeCartItem,
} from "./cart.service.js";

// Get Logged-in User ID
const getUserId = (req: Request): string | null => {
    return req.user?.id ?? null;
};

// Get Route Parameter ID
const getParamId = (
    id: string | string[] | undefined,
): string | null => {
    if (typeof id === "string") return id;
    if (Array.isArray(id)) return id[0] ?? null;
    return null;
};

// Handle Service Errors
const handleCartError = (
    error: unknown,
    res: Response,
): void => {
    if (error instanceof Error) {
        switch (error.message) {
            case "PRODUCT_NOT_FOUND":
                res.status(404).json({
                    success: false,
                    message: "Active product not found.",
                });
                return;

            case "INSUFFICIENT_STOCK":
                res.status(400).json({
                    success: false,
                    message: "Requested quantity exceeds available stock.",
                });
                return;

            case "CART_ITEM_NOT_FOUND":
                res.status(404).json({
                    success: false,
                    message: "Cart item not found.",
                });
                return;

            case "CART_NOT_FOUND":
                res.status(404).json({
                    success: false,
                    message: "Cart not found.",
                });
                return;
        }
    }

    console.error("Cart error:", error);

    res.status(500).json({
        success: false,
        message: "Something went wrong with your cart.",
    });
};

// Add Product to Cart
export const addProductToCart = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const validation = addToCartSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed.",
                errors: validation.error.issues,
            });
            return;
        }

        const { productId, quantity } = validation.data;

        const cart = await addToCart(userId, productId, quantity);

        res.status(200).json({
            success: true,
            message: "Product added to cart successfully.",
            data: { cart },
        });
    } catch (error) {
        handleCartError(error, res);
    }
};

// Get My Cart
export const getMyCartController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const cart = await getMyCart(userId);

        res.status(200).json({
            success: true,
            message: "Cart retrieved successfully.",
            data: {
                cart: cart ?? {
                    userId,
                    items: [],
                },
            },
        });
    } catch (error) {
        handleCartError(error, res);
    }
};

// Update Cart Item Quantity
export const updateCartItemController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);
        const productId = getParamId(req.params.productId);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!productId || !ObjectId.isValid(productId)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const validation = updateCartItemSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed.",
                errors: validation.error.issues,
            });
            return;
        }

        const cart = await updateCartItem(
            userId,
            productId,
            validation.data.quantity,
        );

        res.status(200).json({
            success: true,
            message: "Cart quantity updated successfully.",
            data: { cart },
        });
    } catch (error) {
        handleCartError(error, res);
    }
};

// Remove Cart Item
export const removeCartItemController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const userId = getUserId(req);
        const productId = getParamId(req.params.productId);

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!productId || !ObjectId.isValid(productId)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const cart = await removeCartItem(userId, productId);

        res.status(200).json({
            success: true,
            message: "Product removed from cart successfully.",
            data: { cart },
        });
    } catch (error) {
        handleCartError(error, res);
    }
};
