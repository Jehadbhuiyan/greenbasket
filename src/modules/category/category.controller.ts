
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { client, getDatabase } from "../../config/database.js";

import {
    createCategorySchema,
    updateCategorySchema,
} from "./category.validation.js";

interface CategoryDocument {
    _id?: ObjectId;
    name: string;
    slug: string;
    description: string;
    image: string;
    status: "ACTIVE" | "INACTIVE";
    _lockVersion?: number;
    createdAt: Date;
    updatedAt: Date;
}

const getParamId = (
    id: string | string[] | undefined,
): string | null => {
    if (typeof id === "string") return id;
    if (Array.isArray(id)) return id[0] ?? null;
    return null;
};

const generateSlug = (name: string): string => {
    return name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
};

// MongoDB duplicate key error
const isDuplicateKeyError = (error: unknown): boolean => {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
    );
};

// Create Category (Admin)
export const createCategory = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {
        const validation = createCategorySchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues,
            });
            return;
        }

        const { name, description, image } = validation.data;
        const slug = generateSlug(name);

        if (!slug) {
            res.status(400).json({
                success: false,
                message: "Invalid category name",
            });
            return;
        }

        const database = getDatabase();

        const categories =
            database.collection<CategoryDocument>("categories");

        const existingCategory = await categories.findOne({ slug });

        if (existingCategory) {
            res.status(409).json({
                success: false,
                message: "Category already exists",
            });
            return;
        }

        const now = new Date();

        const category: CategoryDocument = {
            name,
            slug,
            description,
            image,
            status: "ACTIVE",
            _lockVersion: 0,
            createdAt: now,
            updatedAt: now,
        };

        const result = await categories.insertOne(category);

        res.status(201).json({
            success: true,
            message: "Category created successfully",
            data: {
                category: {
                    _id: result.insertedId,
                    ...category,
                },
            },
        });
    } catch (error) {
        if (isDuplicateKeyError(error)) {
            res.status(409).json({
                success: false,
                message: "Category already exists",
            });
            return;
        }

        console.error("Create category error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to create category",
        });
    }
};

// Get All Active Categories (Public)
export const getAllCategories = async (
    _req: Request,
    res: Response,
): Promise<void> => {
    try {
        const database = getDatabase();

        const categories = await database
            .collection<CategoryDocument>("categories")
            .find(
                { status: "ACTIVE" },
                {
                    projection: {
                        _lockVersion: 0,
                    },
                },
            )
            .sort({ name: 1 })
            .toArray();

        res.status(200).json({
            success: true,
            message: "Categories retrieved successfully",
            data: {
                categories,
                total: categories.length,
            },
        });
    } catch (error) {
        console.error("Get categories error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve categories",
        });
    }
};

// Get All Categories Including Inactive (Admin)
export const getAllCategoriesForAdmin = async (
    _req: Request,
    res: Response,
): Promise<void> => {
    try {
        const database = getDatabase();

        const categories = await database
            .collection<CategoryDocument>("categories")
            .find(
                {},
                {
                    projection: {
                        _lockVersion: 0,
                    },
                },
            )
            .sort({ createdAt: -1 })
            .toArray();

        const activeCount = categories.filter(
            (category) => category.status === "ACTIVE",
        ).length;

        res.status(200).json({
            success: true,
            message: "All categories retrieved successfully",
            data: {
                categories,
                total: categories.length,
                activeCount,
                inactiveCount: categories.length - activeCount,
            },
        });
    } catch (error) {
        console.error("Get admin categories error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve categories",
        });
    }
};

// Update Category (Admin)
export const updateCategory = async (
    req: Request,
    res: Response,
): Promise<void> => {
    const session = client.startSession();

    try {
        const id = getParamId(req.params.id);

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid category ID",
            });
            return;
        }

        const validation = updateCategorySchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues,
            });
            return;
        }

        const database = getDatabase();

        const categories =
            database.collection<CategoryDocument>("categories");

        const categoryId = new ObjectId(id);
        const updateData = validation.data;

        const updateFields: Record<string, unknown> = {
            ...updateData,
            updatedAt: new Date(),
        };

        if (updateData.name !== undefined) {
            const slug = generateSlug(updateData.name);

            if (!slug) {
                res.status(400).json({
                    success: false,
                    message: "Invalid category name",
                });
                return;
            }

            updateFields.slug = slug;
        }

        let categoryNotFound = false;
        let updatedCategory: CategoryDocument | null = null;

        await session.withTransaction(async () => {
            categoryNotFound = false;
            updatedCategory = null;

            // Lock category before updating.
            const lockResult = await categories.updateOne(
                { _id: categoryId },
                {
                    $inc: {
                        _lockVersion: 1,
                    },
                },
                { session },
            );

            if (lockResult.matchedCount === 0) {
                categoryNotFound = true;
                return;
            }

            const result = await categories.updateOne(
                { _id: categoryId },
                {
                    $set: updateFields,
                },
                { session },
            );

            if (result.matchedCount === 0) {
                categoryNotFound = true;
                return;
            }

            updatedCategory = await categories.findOne(
                { _id: categoryId },
                { session },
            );
        });

        if (categoryNotFound || !updatedCategory) {
            res.status(404).json({
                success: false,
                message: "Category not found",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Category updated successfully",
            data: {
                category: updatedCategory,
            },
        });
    } catch (error) {
        if (isDuplicateKeyError(error)) {
            res.status(409).json({
                success: false,
                message: "Category name already exists",
            });
            return;
        }

        console.error("Update category error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update category",
        });
    } finally {
        await session.endSession();
    }
};

// Delete Category (Admin)
export const deleteCategory = async (
    req: Request,
    res: Response,
): Promise<void> => {
    const session = client.startSession();

    try {
        const id = getParamId(req.params.id);

        if (!id || !ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Invalid category ID",
            });
            return;
        }

        const database = getDatabase();

        const categoryId = new ObjectId(id);

        const categories =
            database.collection<CategoryDocument>("categories");

        const products = database.collection("products");

        let categoryNotFound = false;
        let productCount = 0;
        let deleted = false;

        await session.withTransaction(async () => {
            // Reset values because MongoDB may retry the transaction.
            categoryNotFound = false;
            productCount = 0;
            deleted = false;

            // Use the same lock strategy as Product controller.
            const lockResult = await categories.updateOne(
                {
                    _id: categoryId,
                },
                {
                    $inc: {
                        _lockVersion: 1,
                    },
                },
                { session },
            );

            if (lockResult.matchedCount === 0) {
                categoryNotFound = true;
                return;
            }

            // Check products using this category.
            productCount = await products.countDocuments(
                { categoryId },
                { session },
            );

            if (productCount > 0) {
                return;
            }

            // Delete category inside the same transaction.
            const deleteResult = await categories.deleteOne(
                { _id: categoryId },
                { session },
            );

            deleted = deleteResult.deletedCount === 1;
        });

        if (categoryNotFound) {
            res.status(404).json({
                success: false,
                message: "Category not found.",
            });
            return;
        }

        if (productCount > 0) {
            res.status(409).json({
                success: false,
                message:
                    "This category is being used by products and cannot be deleted.",
                data: {
                    productCount,
                },
            });
            return;
        }

        if (!deleted) {
            res.status(409).json({
                success: false,
                message: "Category could not be deleted.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Category deleted successfully.",
        });
    } catch (error) {
        console.error("Delete category error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete category.",
        });
    } finally {
        await session.endSession();
    }
};
