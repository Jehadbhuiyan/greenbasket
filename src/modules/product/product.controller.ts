
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { client, getDatabase } from "../../config/database.js";

import {
    createProductSchema,
    updateProductSchema,
} from "./product.validation.js";

import type { Product } from "./product.interface.js";
import type { ProductQueryParams } from "./product.query.js";

import {
    getPublicProductById,
    getPublicProducts,
} from "./product.service.js";

// Safely get route parameter ID (Express 5)
const getParamId = (
    id: string | string[] | undefined,
): string | null => {
    if (typeof id === "string") return id;
    if (Array.isArray(id)) return id[0] ?? null;
    return null;
};

// Create Product
export const createProduct = async (
    req: Request,
    res: Response,
): Promise<void> => {
    const session = client.startSession();

    try {
        const managerId = req.user?.id;

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const validation = createProductSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed.",
                errors: validation.error.issues,
            });
            return;
        }

        const {
            name,
            description,
            price,
            discountPrice,
            image,
            categoryId,
            stock,
            unit,
        } = validation.data;

        const database = getDatabase();

        const stores = database.collection("stores");
        const products = database.collection<Product>("products");
        const categories = database.collection("categories");

        const store = await stores.findOne({ managerId });

        if (!store) {
            res.status(404).json({
                success: false,
                message: "Store not found.",
            });
            return;
        }

        if (store.status !== "ACTIVE") {
            res.status(403).json({
                success: false,
                message: "Your store is not active.",
            });
            return;
        }

        if (!(store._id instanceof ObjectId)) {
            res.status(500).json({
                success: false,
                message: "Invalid store configuration.",
            });
            return;
        }

        const categoryObjectId = new ObjectId(categoryId);
        const now = new Date();

        const product: Product = {
            name,
            description,
            price,
            discountPrice: discountPrice ?? null,
            image,
            categoryId: categoryObjectId,
            storeId: store._id,
            managerId,
            stock,
            reservedStock: 0,
            unit,
            status: "ACTIVE",
            createdAt: now,
            updatedAt: now,
        };

        let categoryNotFound = false;
        let insertedId: ObjectId | null = null;

        await session.withTransaction(async () => {
            // Reset values because MongoDB may retry the transaction.
            categoryNotFound = false;
            insertedId = null;

            // Write-lock and validate the category.
            const categoryResult = await categories.updateOne(
                {
                    _id: categoryObjectId,
                    status: "ACTIVE",
                },
                {
                    $inc: {
                        _lockVersion: 1,
                    },
                },
                { session },
            );

            if (categoryResult.matchedCount === 0) {
                categoryNotFound = true;
                return;
            }

            // Insert product in the same transaction.
            const result = await products.insertOne(product, {
                session,
            });

            insertedId = result.insertedId;
        });

        if (categoryNotFound || !insertedId) {
            res.status(404).json({
                success: false,
                message: "Active category not found.",
            });
            return;
        }

        res.status(201).json({
            success: true,
            message: "Product created successfully.",
            data: {
                product: {
                    _id: insertedId,
                    ...product,
                },
            },
        });
    } catch (error) {
        console.error("Create product error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to create product.",
        });
    } finally {
        await session.endSession();
    }
};

// Get Manager's Own Products
export const getMyProducts = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const managerId = req.user?.id;

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        const database = getDatabase();

        const products = await database
            .collection<Product>("products")
            .find({ managerId })
            .sort({ createdAt: -1 })
            .toArray();

        res.status(200).json({
            success: true,
            message: "Products retrieved successfully.",
            data: {
                products,
                total: products.length,
            },
        });
    } catch (error) {
        console.error("Get products error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve products.",
        });
    }
};

// Update Product Details
export const updateProduct = async (
    req: Request,
    res: Response,
): Promise<void> => {
    const session = client.startSession();

    try {
        const managerId = req.user?.id;
        const id = getParamId(req.params.id);

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const validation = updateProductSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed.",
                errors: validation.error.issues,
            });
            return;
        }

        const database = getDatabase();

        const products = database.collection<Product>("products");
        const categories = database.collection("categories");

        const productId = new ObjectId(id);
        const updateData = validation.data;

        const product = await products.findOne({
            _id: productId,
            managerId,
            status: "ACTIVE",
        });

        if (!product) {
            res.status(404).json({
                success: false,
                message: "Active product not found.",
            });
            return;
        }

        // Calculate final price.
        const finalPrice = updateData.price ?? product.price;

        const finalDiscountPrice =
            updateData.discountPrice !== undefined
                ? updateData.discountPrice
                : product.discountPrice;

        if (
            finalDiscountPrice != null &&
            finalDiscountPrice >= finalPrice
        ) {
            res.status(400).json({
                success: false,
                message:
                    "Discount price must be lower than regular price.",
            });
            return;
        }

        const updateFields: Record<string, unknown> = {
            ...updateData,
            updatedAt: new Date(),
        };

        // Never allow reservedStock changes.
        delete updateFields.reservedStock;

        const nextCategoryId = updateData.categoryId
            ? new ObjectId(updateData.categoryId)
            : product.categoryId;

        updateFields.categoryId = nextCategoryId;

        const categoryChanged = !nextCategoryId.equals(
            product.categoryId,
        );

        let categoryNotFound = false;
        let productNotFound = false;
        let updatedProduct: Product | null = null;

        await session.withTransaction(async () => {
            // Reset values because MongoDB may retry the transaction.
            categoryNotFound = false;
            productNotFound = false;
            updatedProduct = null;

            // Lock old and new categories in a consistent order.
            const categoryIds = [
                product.categoryId,
                nextCategoryId,
            ].filter(
                (categoryId, index, array) =>
                    array.findIndex((item) =>
                        item.equals(categoryId),
                    ) === index,
            );

            categoryIds.sort((a, b) =>
                a.toHexString().localeCompare(b.toHexString()),
            );

            for (const categoryId of categoryIds) {
                const isNewCategory =
                    categoryChanged &&
                    categoryId.equals(nextCategoryId);

                const filter: Record<string, unknown> = {
                    _id: categoryId,
                };

                // A new category must be active.
                if (isNewCategory) {
                    filter.status = "ACTIVE";
                }

                const categoryResult = await categories.updateOne(
                    filter,
                    {
                        $inc: {
                            _lockVersion: 1,
                        },
                    },
                    { session },
                );

                if (categoryResult.matchedCount === 0) {
                    categoryNotFound = true;
                    return;
                }
            }

            // Update only the manager's own active product.
            const result = await products.updateOne(
                {
                    _id: productId,
                    managerId,
                    status: "ACTIVE",
                    updatedAt: product.updatedAt,
                },
                {
                    $set: updateFields,
                },
                { session },
            );

            if (result.matchedCount === 0) {
                productNotFound = true;
                return;
            }

            updatedProduct = await products.findOne(
                {
                    _id: productId,
                    managerId,
                },
                { session },
            );
        });

        if (categoryNotFound) {
            res.status(404).json({
                success: false,
                message: "Category not found or inactive.",
            });
            return;
        }

        if (productNotFound || !updatedProduct) {
            res.status(404).json({
                success: false,
                message:
                    "Product not found or it has been modified. Please refresh and try again.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Product updated successfully.",
            data: {
                product: updatedProduct,
            },
        });
    } catch (error) {
        console.error("Update product error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update product.",
        });
    } finally {
        await session.endSession();
    }
};

// Activate / Deactivate Product
export const updateProductStatus = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const managerId = req.user?.id;
        const id = getParamId(req.params.id);
        const { status, price, stock } = req.body;

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        if (status !== "ACTIVE" && status !== "INACTIVE") {
            res.status(400).json({
                success: false,
                message: "Invalid product status.",
            });
            return;
        }

        const database = getDatabase();
        const products = database.collection<Product>("products");
        const productId = new ObjectId(id);

        // Deactivate an active product.
        if (status === "INACTIVE") {
            const result = await products.updateOne(
                {
                    _id: productId,
                    managerId,
                    status: "ACTIVE",
                },
                {
                    $set: {
                        status: "INACTIVE",
                        updatedAt: new Date(),
                    },
                },
            );

            if (result.matchedCount === 0) {
                res.status(404).json({
                    success: false,
                    message: "Active product not found.",
                });
                return;
            }

            res.status(200).json({
                success: true,
                message: "Product deactivated successfully.",
            });
            return;
        }

        // Validate price and stock before reactivation.
        if (
            typeof price !== "number" ||
            !Number.isFinite(price) ||
            price <= 0 ||
            typeof stock !== "number" ||
            !Number.isInteger(stock) ||
            stock <= 0
        ) {
            res.status(400).json({
                success: false,
                message:
                    "A valid price and stock quantity greater than zero are required to activate a product.",
            });
            return;
        }

        const result = await products.updateOne(
            {
                _id: productId,
                managerId,
                status: "INACTIVE",
            },
            {
                $set: {
                    price,
                    stock,
                    status: "ACTIVE",
                    updatedAt: new Date(),
                },
            },
        );

        if (result.matchedCount === 0) {
            res.status(404).json({
                success: false,
                message: "Inactive product not found.",
            });
            return;
        }

        const updatedProduct = await products.findOne({
            _id: productId,
            managerId,
        });

        res.status(200).json({
            success: true,
            message: "Product activated successfully.",
            data: {
                product: updatedProduct,
            },
        });
    } catch (error) {
        console.error("Update product status error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update product status.",
        });
    }
};

// Permanently Delete Product
export const deleteProduct = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const managerId = req.user?.id;
        const id = getParamId(req.params.id);

        if (!managerId) {
            res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
            return;
        }

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const database = getDatabase();

        const result = await database
            .collection<Product>("products")
            .deleteOne({
                _id: new ObjectId(id),
                managerId,
                reservedStock: 0,
            });

        if (result.deletedCount === 0) {
            res.status(404).json({
                success: false,
                message:
                    "Product not found or has reserved stock and cannot be deleted.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Product permanently deleted.",
        });
    } catch (error) {
        console.error("Permanent delete product error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to permanently delete product.",
        });
    }
};

// Get Public Products
// Get Public Products
// Get Public Products
export const getPublicProductsController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const {
            search,
            category,
            minPrice,
            maxPrice,
            sort,
            page,
            limit,
            shuffleSeed,
            discountOnly,
        } = req.query;

        const params: ProductQueryParams = {
            ...(typeof search === "string" && {
                search,
            }),

            ...(typeof category === "string" && {
                category,
            }),

            ...(typeof minPrice === "string" &&
                minPrice.trim() !== "" && {
                minPrice: Number(minPrice),
            }),

            ...(typeof maxPrice === "string" &&
                maxPrice.trim() !== "" && {
                maxPrice: Number(maxPrice),
            }),

            ...(typeof sort === "string" && {
                sort,
            }),

            ...(typeof page === "string" && {
                page: Number(page),
            }),

            ...(typeof limit === "string" && {
                limit: Number(limit),
            }),

            ...(typeof shuffleSeed === "string" && {
                shuffleSeed,
            }),

            ...(typeof discountOnly === "string" && {
                discountOnly,
            }),
        };

        const result = await getPublicProducts(params);

        res.status(200).json({
            success: true,
            message: "Products retrieved successfully.",
            data: result,
        });
    } catch (error) {
        console.error("Get public products error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve products.",
        });
    }
};
// Get Public Product By ID
export const getPublicProductByIdController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const id = getParamId(req.params.id);

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid product ID.",
            });
            return;
        }

        const product = await getPublicProductById(id);

        if (!product) {
            res.status(404).json({
                success: false,
                message: "Product not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Product retrieved successfully.",
            data: { product },
        });
    } catch (error) {
        console.error("Get public product details error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve product.",
        });
    }
};
