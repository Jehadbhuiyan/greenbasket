
import { getDatabase } from "../../config/database.js";
import type { Product } from "./product.interface.js";
import { ObjectId } from "mongodb";

import {
    buildProductFilter,
    getProductSort,
    getPagination,
    type ProductQueryParams,
} from "./product.query.js";

// Get Public Products With Store and Category Information
export const getPublicProducts = async (
    params: ProductQueryParams,
) => {
    const database = getDatabase();

    const productsCollection =
        database.collection<Product>("products");

    const filter = buildProductFilter(params);

    const { page, limit, skip } = getPagination(
        params.page,
        params.limit,
    );

    // Validate random seed.
    const parsedSeed = Number(params.shuffleSeed);

    const shuffleSeed =
        Number.isSafeInteger(parsedSeed) &&
            parsedSeed > 0 &&
            parsedSeed < 2147483647
            ? parsedSeed
            : 1;

    const isRandomSort = params.sort === "random";

    // Use deterministic random sorting.
    // Same seed + same product ID = same sorting key.
    const sort = isRandomSort
        ? { _shuffleKey: 1 as const, _id: 1 as const }
        : getProductSort(params.sort);

    const pipeline: Record<string, any>[] = [
        // Only active products.
        {
            $match: filter,
        },

        // Get store information.
        {
            $lookup: {
                from: "stores",
                localField: "storeId",
                foreignField: "_id",
                as: "store",
            },
        },

        // Remove products without a valid store.
        {
            $unwind: "$store",
        },

        // Only active stores.
        {
            $match: {
                "store.status": "ACTIVE",
            },
        },

        // Get category information.
        {
            $lookup: {
                from: "categories",
                localField: "categoryId",
                foreignField: "_id",
                as: "category",
            },
        },

        // Remove products without a valid category.
        {
            $unwind: "$category",
        },

        // Only active categories.
        {
            $match: {
                "category.status": "ACTIVE",
            },
        },
    ];

    // Filter discounted products on the backend.
    if (params.discountOnly === "true") {
        pipeline.push({
            $match: {
                $expr: {
                    $and: [
                        {
                            $gt: [
                                "$discountPrice",
                                0,
                            ],
                        },
                        {
                            $lt: [
                                "$discountPrice",
                                "$price",
                            ],
                        },
                    ],
                },
            },
        });
    }

    // Generate a deterministic shuffle key.
    // This keeps the random order stable across pagination.
    if (isRandomSort) {
        pipeline.push({
            $addFields: {
                _shuffleKey: {
                    $reduce: {
                        input: {
                            $range: [0, 24],
                        },
                        initialValue: shuffleSeed,
                        in: {
                            $mod: [
                                {
                                    $add: [
                                        {
                                            $multiply: [
                                                "$$value",
                                                31,
                                            ],
                                        },
                                        {
                                            $indexOfBytes: [
                                                "0123456789abcdef",
                                                {
                                                    $substrBytes: [
                                                        {
                                                            $toString: "$_id",
                                                        },
                                                        "$$this",
                                                        1,
                                                    ],
                                                },
                                            ],
                                        },
                                    ],
                                },
                                2147483647,
                            ],
                        },
                    },
                },
            },
        });
    }

    // Calculate total and paginated products.
    // Both use the same filtered dataset.
    pipeline.push({
        $facet: {
            products: [
                {
                    $sort: sort,
                },
                {
                    $skip: skip,
                },
                {
                    $limit: limit,
                },
                {
                    $project: {
                        name: 1,
                        description: 1,
                        price: 1,
                        discountPrice: 1,
                        image: 1,
                        categoryId: 1,
                        storeId: 1,
                        stock: 1,
                        unit: 1,
                        status: 1,
                        createdAt: 1,
                        updatedAt: 1,

                        store: {
                            storeName: "$store.storeName",
                        },

                        category: {
                            _id: "$category._id",
                            name: "$category.name",
                            slug: "$category.slug",
                        },
                    },
                },
            ],

            metadata: [
                {
                    $count: "total",
                },
            ],
        },
    });

    const result = await productsCollection
        .aggregate(pipeline)
        .toArray();

    const products = result[0]?.products ?? [];
    const total = result[0]?.metadata?.[0]?.total ?? 0;

    return {
        products,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
        },
    };
};

// Get Public Product By ID With Store and Category Information
export const getPublicProductById = async (id: string) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const products = await database
        .collection<Product>("products")
        .aggregate([
            {
                $match: {
                    _id: new ObjectId(id),
                    status: "ACTIVE",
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
                $unwind: "$store",
            },

            {
                $match: {
                    "store.status": "ACTIVE",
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
                $unwind: "$category",
            },

            {
                $match: {
                    "category.status": "ACTIVE",
                },
            },

            {
                $project: {
                    name: 1,
                    description: 1,
                    price: 1,
                    discountPrice: 1,
                    image: 1,
                    categoryId: 1,
                    storeId: 1,
                    stock: 1,
                    unit: 1,
                    status: 1,
                    createdAt: 1,
                    updatedAt: 1,

                    store: {
                        storeName: "$store.storeName",
                    },

                    category: {
                        _id: "$category._id",
                        name: "$category.name",
                        slug: "$category.slug",
                    },
                },
            },
        ])
        .toArray();

    return products[0] ?? null;
};
