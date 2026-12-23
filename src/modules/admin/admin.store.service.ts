
import { ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { AdminStoreQuery } from "./admin.validation.js";

// ============================================
// Shared Search Stages
// ============================================

const escapeRegex = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getManagerLookupStage = () => ({
    $lookup: {
        from: "user",
        let: { managerId: "$managerId" },
        pipeline: [
            {
                $match: {
                    $expr: {
                        $eq: [
                            { $toString: "$_id" },
                            "$$managerId",
                        ],
                    },
                },
            },
            {
                $project: {
                    name: 1,
                    email: 1,
                    image: 1,
                    status: 1,
                },
            },
        ],
        as: "manager",
    },
});

const getSearchStages = (search?: string) => {
    if (!search?.trim()) return [];

    const escapedSearch = escapeRegex(search.trim());

    return [
        {
            $match: {
                $or: [
                    {
                        storeName: {
                            $regex: escapedSearch,
                            $options: "i",
                        },
                    },
                    {
                        "manager.name": {
                            $regex: escapedSearch,
                            $options: "i",
                        },
                    },
                    {
                        "manager.email": {
                            $regex: escapedSearch,
                            $options: "i",
                        },
                    },
                ],
            },
        },
    ];
};

// ============================================
// Get Admin Stores
// ============================================

export const getAdminStores = async (query: AdminStoreQuery) => {
    const database = getDatabase();

    const { search, page, limit } = query;

    const skip = (page - 1) * limit;

    const searchStages = getSearchStages(search);

    const [stores, totalResult, statsResult] = await Promise.all([
        // Store List
        database.collection("stores")
            .aggregate([
                getManagerLookupStage(),

                {
                    $unwind: {
                        path: "$manager",
                        preserveNullAndEmptyArrays: true,
                    },
                },

                ...searchStages,

                {
                    $lookup: {
                        from: "products",
                        localField: "_id",
                        foreignField: "storeId",
                        as: "products",
                    },
                },

                {
                    $lookup: {
                        from: "orders",
                        let: { storeId: "$_id" },
                        pipeline: [
                            { $unwind: "$storeOrders" },
                            {
                                $match: {
                                    $expr: {
                                        $eq: [
                                            "$storeOrders.storeId",
                                            "$$storeId",
                                        ],
                                    },
                                },
                            },
                            {
                                $group: {
                                    _id: null,
                                    totalOrders: { $sum: 1 },
                                    totalSales: {
                                        $sum: {
                                            $cond: [
                                                {
                                                    $eq: [
                                                        "$payment.status",
                                                        "PAID",
                                                    ],
                                                },
                                                {
                                                    $max: [
                                                        {
                                                            $subtract: [
                                                                {
                                                                    $ifNull: [
                                                                        "$storeOrders.subtotal",
                                                                        0,
                                                                    ],
                                                                },
                                                                {
                                                                    $ifNull: [
                                                                        "$storeOrders.discount",
                                                                        0,
                                                                    ],
                                                                },
                                                            ],
                                                        },
                                                        0,
                                                    ],
                                                },
                                                0,
                                            ],
                                        },
                                    },
                                },
                            },
                        ],
                        as: "orderStats",
                    },
                },

                {
                    $addFields: {
                        productCount: { $size: "$products" },

                        orderCount: {
                            $ifNull: [
                                {
                                    $arrayElemAt: [
                                        "$orderStats.totalOrders",
                                        0,
                                    ],
                                },
                                0,
                            ],
                        },

                        totalSales: {
                            $ifNull: [
                                {
                                    $arrayElemAt: [
                                        "$orderStats.totalSales",
                                        0,
                                    ],
                                },
                                0,
                            ],
                        },

                        managerStatus: {
                            $ifNull: ["$manager.status", "ACTIVE"],
                        },
                    },
                },

                {
                    $project: {
                        _id: 1,
                        storeName: 1,
                        phone: 1,
                        location: 1,
                        image: 1,
                        managerId: 1,
                        manager: 1,
                        productCount: 1,
                        orderCount: 1,
                        totalSales: 1,

                        status: {
                            $cond: [
                                { $eq: ["$managerStatus", "BLOCKED"] },
                                "SUSPENDED",
                                "ACTIVE",
                            ],
                        },

                        createdAt: 1,
                    },
                },

                { $sort: { createdAt: -1 } },
                { $skip: skip },
                { $limit: limit },
            ])
            .toArray(),

        // Search-based Pagination Count
        database.collection("stores")
            .aggregate([
                getManagerLookupStage(),

                {
                    $unwind: {
                        path: "$manager",
                        preserveNullAndEmptyArrays: true,
                    },
                },

                ...searchStages,

                { $count: "totalStores" },
            ])
            .toArray(),

        // Marketplace-wide Store Stats
        database.collection("stores")
            .aggregate([
                getManagerLookupStage(),

                {
                    $unwind: {
                        path: "$manager",
                        preserveNullAndEmptyArrays: true,
                    },
                },

                {
                    $group: {
                        _id: {
                            $cond: [
                                { $eq: ["$manager.status", "BLOCKED"] },
                                "SUSPENDED",
                                "ACTIVE",
                            ],
                        },
                        count: { $sum: 1 },
                    },
                },
            ])
            .toArray(),
    ]);

    const totalStoreCount = totalResult[0]?.totalStores ?? 0;

    const activeCount = statsResult.find(
        (item) => item._id === "ACTIVE",
    )?.count ?? 0;

    const suspendedCount = statsResult.find(
        (item) => item._id === "SUSPENDED",
    )?.count ?? 0;

    return {
        stats: {
            totalStores: activeCount + suspendedCount,
            activeStores: activeCount,
            suspendedStores: suspendedCount,
        },

        stores: stores.map((store) => ({
            _id: store._id.toString(),
            storeName: store.storeName,
            phone: store.phone,
            location: store.location,
            image: store.image ?? "",
            managerId: store.managerId,

            manager: store.manager
                ? {
                    name: store.manager.name,
                    email: store.manager.email,
                    image: store.manager.image ?? null,
                }
                : null,

            products: store.productCount,
            orders: store.orderCount,

            totalSales: Math.round(
                (store.totalSales + Number.EPSILON) * 100,
            ) / 100,

            status: store.status,
            createdAt: store.createdAt,
        })),

        pagination: {
            currentPage: page,
            limit,
            totalStores: totalStoreCount,
            totalPages: Math.ceil(totalStoreCount / limit),
            hasNextPage: page < Math.ceil(totalStoreCount / limit),
            hasPrevPage: page > 1,
        },
    };
};

// ============================================
// Get Single Admin Store Details
// ============================================

export const getAdminStoreById = async (storeId: string) => {
    if (!ObjectId.isValid(storeId)) {
        return null;
    }

    const database = getDatabase();

    const stores = await database.collection("stores")
        .aggregate([
            {
                $match: {
                    _id: new ObjectId(storeId),
                },
            },

            getManagerLookupStage(),

            {
                $unwind: {
                    path: "$manager",
                    preserveNullAndEmptyArrays: true,
                },
            },

            {
                $lookup: {
                    from: "products",
                    localField: "_id",
                    foreignField: "storeId",
                    as: "products",
                },
            },

            {
                $lookup: {
                    from: "orders",
                    let: { storeId: "$_id" },
                    pipeline: [
                        { $unwind: "$storeOrders" },
                        {
                            $match: {
                                $expr: {
                                    $eq: [
                                        "$storeOrders.storeId",
                                        "$$storeId",
                                    ],
                                },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                totalOrders: { $sum: 1 },
                                totalSales: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $eq: [
                                                    "$payment.status",
                                                    "PAID",
                                                ],
                                            },
                                            {
                                                $max: [
                                                    {
                                                        $subtract: [
                                                            {
                                                                $ifNull: [
                                                                    "$storeOrders.subtotal",
                                                                    0,
                                                                ],
                                                            },
                                                            {
                                                                $ifNull: [
                                                                    "$storeOrders.discount",
                                                                    0,
                                                                ],
                                                            },
                                                        ],
                                                    },
                                                    0,
                                                ],
                                            },
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                    as: "orderStats",
                },
            },

            {
                $addFields: {
                    productCount: { $size: "$products" },

                    orderCount: {
                        $ifNull: [
                            {
                                $arrayElemAt: [
                                    "$orderStats.totalOrders",
                                    0,
                                ],
                            },
                            0,
                        ],
                    },

                    totalSales: {
                        $ifNull: [
                            {
                                $arrayElemAt: [
                                    "$orderStats.totalSales",
                                    0,
                                ],
                            },
                            0,
                        ],
                    },

                    managerStatus: {
                        $ifNull: ["$manager.status", "ACTIVE"],
                    },
                },
            },

            {
                $project: {
                    _id: 1,
                    storeName: 1,
                    phone: 1,
                    location: 1,
                    image: 1,
                    managerId: 1,
                    manager: 1,
                    productCount: 1,
                    orderCount: 1,
                    totalSales: 1,

                    status: {
                        $cond: [
                            { $eq: ["$managerStatus", "BLOCKED"] },
                            "SUSPENDED",
                            "ACTIVE",
                        ],
                    },

                    createdAt: 1,
                },
            },

            { $limit: 1 },
        ])
        .toArray();

    const store = stores[0];

    if (!store) return null;

    return {
        _id: store._id.toString(),
        storeName: store.storeName,
        phone: store.phone,
        location: store.location,
        image: store.image ?? "",
        managerId: store.managerId,

        manager: store.manager
            ? {
                name: store.manager.name,
                email: store.manager.email,
                image: store.manager.image ?? null,
            }
            : null,

        products: store.productCount,
        orders: store.orderCount,

        totalSales: Math.round(
            (store.totalSales + Number.EPSILON) * 100,
        ) / 100,

        status: store.status,
        createdAt: store.createdAt,
    };
};
