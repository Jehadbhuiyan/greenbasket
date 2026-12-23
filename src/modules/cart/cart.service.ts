
import { ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";

import type { Cart } from "./cart.interface.js";
import type { Product } from "../product/product.interface.js";

const getCartCollection = () => {
    return getDatabase().collection<Cart>("carts");
};

// ============================================
// Helper: Calculate Available Stock
// ============================================

const getAvailableStock = (product: Product): number => {
    return Math.max(
        0,
        product.stock - (product.reservedStock ?? 0),
    );
};

// ============================================
// Get Customer Cart With Products
// ============================================


export const getMyCart = async (userId: string) => {
    const carts = getCartCollection();

    const result = await carts.aggregate([
        {
            $match: { userId },
        },
        {
            $lookup: {
                from: "products",
                let: {
                    productIds: "$items.productId",
                },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $in: ["$_id", "$$productIds"],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "categories",
                            localField: "categoryId",
                            foreignField: "_id",
                            as: "category",
                        },
                    },
                    {
                        $unwind: {
                            path: "$category",
                            preserveNullAndEmptyArrays: true,
                        },
                    },
                    {
                        $lookup: {
                            from: "stores",
                            localField: "storeId",
                            foreignField: "_id",
                            as: "store",
                        },
                    },
                    {
                        $unwind: {
                            path: "$store",
                            preserveNullAndEmptyArrays: true,
                        },
                    },
                    {
                        $addFields: {
                            reservedStock: {
                                $ifNull: ["$reservedStock", 0],
                            },
                        },
                    },
                    {
                        $addFields: {
                            availableStock: {
                                $max: [
                                    0,
                                    {
                                        $subtract: [
                                            "$stock",
                                            "$reservedStock",
                                        ],
                                    },
                                ],
                            },
                        },
                    },
                    {
                        $project: {
                            _id: 1,
                            name: 1,
                            description: 1,
                            price: 1,
                            discountPrice: 1,
                            image: 1,
                            stock: 1,
                            reservedStock: 1,
                            availableStock: 1,
                            unit: 1,
                            status: 1,

                            // Store MongoDB ObjectId as string
                            storeId: {
                                $toString: "$storeId",
                            },

                            category: "$category.name",

                            // Store name remains separate
                            store: "$store.storeName",
                        },
                    },
                ],
                as: "productDetails",
            },
        },
        {
            $set: {
                items: {
                    $map: {
                        input: "$items",
                        as: "item",
                        in: {
                            $mergeObjects: [
                                "$$item",
                                {
                                    product: {
                                        $arrayElemAt: [
                                            {
                                                $filter: {
                                                    input: "$productDetails",
                                                    as: "product",
                                                    cond: {
                                                        $eq: [
                                                            "$$product._id",
                                                            "$$item.productId",
                                                        ],
                                                    },
                                                },
                                            },
                                            0,
                                        ],
                                    },
                                },
                            ],
                        },
                    },
                },
            },
        },
        {
            $project: {
                productDetails: 0,
            },
        },
    ]).toArray();

    return result[0] ?? null;
};


// ============================================
// Add Product to Cart
// ============================================

export const addToCart = async (
    userId: string,
    productId: string,
    quantity: number,
) => {
    const database = getDatabase();

    const products = database.collection<Product>("products");
    const carts = getCartCollection();

    const productObjectId = new ObjectId(productId);

    const product = await products.findOne({
        _id: productObjectId,
        status: "ACTIVE",
    });

    if (!product) {
        throw new Error("PRODUCT_NOT_FOUND");
    }

    const availableStock = getAvailableStock(product);

    if (quantity <= 0 || quantity > availableStock) {
        throw new Error("INSUFFICIENT_STOCK");
    }

    const now = new Date();

    const cart = await carts.findOne({ userId });

    if (!cart) {
        await carts.insertOne({
            userId,
            items: [
                {
                    productId: productObjectId,
                    quantity,
                    addedAt: now,
                },
            ],
            createdAt: now,
            updatedAt: now,
        });

        return await getMyCart(userId);
    }

    const existingItem = cart.items.find(
        (item) =>
            item.productId.toString() === productId,
    );

    if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;

        if (newQuantity > availableStock) {
            throw new Error("INSUFFICIENT_STOCK");
        }

        await carts.updateOne(
            {
                userId,
                "items.productId": productObjectId,
            },
            {
                $inc: {
                    "items.$.quantity": quantity,
                },
                $set: {
                    updatedAt: now,
                },
            },
        );
    } else {
        await carts.updateOne(
            { userId },
            {
                $push: {
                    items: {
                        productId: productObjectId,
                        quantity,
                        addedAt: now,
                    },
                },
                $set: {
                    updatedAt: now,
                },
            },
        );
    }

    return await getMyCart(userId);
};

// ============================================
// Update Cart Item Quantity
// ============================================

export const updateCartItem = async (
    userId: string,
    productId: string,
    quantity: number,
) => {
    const database = getDatabase();

    const products = database.collection<Product>("products");

    const productObjectId = new ObjectId(productId);

    const product = await products.findOne({
        _id: productObjectId,
        status: "ACTIVE",
    });

    if (!product) {
        throw new Error("PRODUCT_NOT_FOUND");
    }

    const availableStock = getAvailableStock(product);

    if (quantity <= 0 || quantity > availableStock) {
        throw new Error("INSUFFICIENT_STOCK");
    }

    const result = await getCartCollection().updateOne(
        {
            userId,
            "items.productId": productObjectId,
        },
        {
            $set: {
                "items.$.quantity": quantity,
                updatedAt: new Date(),
            },
        },
    );

    if (result.matchedCount === 0) {
        throw new Error("CART_ITEM_NOT_FOUND");
    }

    return await getMyCart(userId);
};

// ============================================
// Remove Product from Cart
// ============================================

export const removeCartItem = async (
    userId: string,
    productId: string,
) => {
    const result = await getCartCollection().updateOne(
        { userId },
        {
            $pull: {
                items: {
                    productId: new ObjectId(productId),
                },
            },
            $set: {
                updatedAt: new Date(),
            },
        },
    );

    if (result.matchedCount === 0) {
        throw new Error("CART_NOT_FOUND");
    }

    return await getMyCart(userId);
};
