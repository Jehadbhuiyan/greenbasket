
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";

import type { OrderStatus } from "../order/order.interface.js";

// ============================================
// Constants & Types
// ============================================

const COMMISSION_RATE = 0.05;
const MANAGER_SHARE = 0.95;

const roundAmount = (amount: number): number =>
    Math.round((amount + Number.EPSILON) * 100) / 100;

interface SalesSummary {
    _id: null;
    totalSales: number;
    paidOrders: number;
}

interface MonthlySalesSummary {
    _id: {
        year: number;
        month: number;
    };
    sales: number;
}

interface OrderStatusSummary {
    _id: OrderStatus;
    count: number;
}

interface TopStoreResult {
    _id: ObjectId;
    name: string;
    manager: string;
    sales: number;
    orders: number;
    managerEarnings: number;
}

interface TopProductResult {
    _id: ObjectId;
    name: string;
    image: string;
    unit: string;
    sold: number;
    revenue: number;
}

// ============================================
// Admin Analytics - Main Summary
// ============================================

export const getAdminAnalytics = async () => {
    const database = getDatabase();
    const orders = database.collection("orders");

    const [
        salesResult,
        orderStatsResult,
        monthlySalesResult,
        marketplaceResult,
        totalOrders,
        topStores,
        topProducts,
    ] = await Promise.all([

        // 1. Total Sales & Commission
        orders.aggregate<SalesSummary>([
            {
                $match: {
                    "payment.status": "PAID",
                },
            },
            {
                $unwind: "$storeOrders",
            },
            {
                $group: {
                    _id: null,
                    totalSales: {
                        $sum: {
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
                    },
                    paidOrders: {
                        $addToSet: "$_id",
                    },
                },
            },
            {
                $project: {
                    _id: 1,
                    totalSales: 1,
                    paidOrders: {
                        $size: "$paidOrders",
                    },
                },
            },
        ]).toArray(),

        // 2. Order Statistics
        orders.aggregate<OrderStatusSummary>([
            {
                $group: {
                    _id: "$status",
                    count: {
                        $sum: 1,
                    },
                },
            },
        ]).toArray(),

        // 3. Monthly Sales
        orders.aggregate<MonthlySalesSummary>([
            {
                $match: {
                    "payment.status": "PAID",
                    "payment.paidAt": {
                        $type: "date",
                    },
                },
            },
            {
                $unwind: "$storeOrders",
            },
            {
                $group: {
                    _id: {
                        year: {
                            $year: "$payment.paidAt",
                        },
                        month: {
                            $month: "$payment.paidAt",
                        },
                    },
                    sales: {
                        $sum: {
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
                    },
                },
            },
            {
                $sort: {
                    "_id.year": 1,
                    "_id.month": 1,
                },
            },
        ]).toArray(),

        // 4. Marketplace Summary
        Promise.all([
            database.collection("user").countDocuments({
                role: "CUSTOMER",
            }),

            database.collection("stores").countDocuments(),

            database.collection("products").countDocuments(),
        ]),

        // 5. Total Parent Orders
        orders.countDocuments(),

        // 6. Top Performing Stores
        getAdminTopStores(),

        // 7. Top Selling Products
        getAdminTopProducts(),
    ]);

    const sales = salesResult[0];

    const totalSales = sales?.totalSales ?? 0;
    const paidOrders = sales?.paidOrders ?? 0;

    const adminCommission = totalSales * COMMISSION_RATE;
    const managerEarnings = totalSales * MANAGER_SHARE;

    // Order status counts
    const orderStatistics: Record<OrderStatus, number> = {
        PENDING: 0,
        CONFIRMED: 0,
        PROCESSING: 0,
        SHIPPED: 0,
        DELIVERED: 0,
        CANCELLED: 0,
    };

    for (const item of orderStatsResult) {
        orderStatistics[item._id] = item.count;
    }

    const [
        totalCustomers,
        totalStores,
        totalProducts,
    ] = marketplaceResult;

    return {
        summary: {
            totalSales: roundAmount(totalSales),
            totalOrders,
            adminCommission: roundAmount(adminCommission),
            managerEarnings: roundAmount(managerEarnings),
        },

        monthlySales: monthlySalesResult.map((item) => ({
            year: item._id.year,
            month: item._id.month,
            sales: roundAmount(item.sales),
        })),

        orderStatistics,

        marketplace: {
            totalCustomers,
            totalStores,
            totalProducts,

            averageOrderValue: paidOrders > 0
                ? roundAmount(totalSales / paidOrders)
                : 0,
        },

        topStores,
        topProducts,
    };
};

// ============================================
// Top Performing Stores
// ============================================

export const getAdminTopStores = async () => {
    const database = getDatabase();

    const result = await database.collection("orders")
        .aggregate<TopStoreResult>([
            {
                $match: {
                    "payment.status": "PAID",
                },
            },
            {
                $unwind: "$storeOrders",
            },
            {
                $group: {
                    _id: "$storeOrders.storeId",

                    storeName: {
                        $first: "$storeOrders.storeName",
                    },

                    managerId: {
                        $first: "$storeOrders.managerId",
                    },

                    sales: {
                        $sum: {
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
                    },

                    orders: {
                        $sum: 1,
                    },
                },
            },
            {
                $lookup: {
                    from: "user",
                    let: {
                        managerId: "$managerId",
                    },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $eq: [
                                        {
                                            $toString: "$_id",
                                        },
                                        "$$managerId",
                                    ],
                                },
                            },
                        },
                        {
                            $project: {
                                _id: 0,
                                name: 1,
                            },
                        },
                    ],
                    as: "manager",
                },
            },
            {
                $project: {
                    _id: 1,
                    name: "$storeName",

                    manager: {
                        $ifNull: [
                            {
                                $arrayElemAt: [
                                    "$manager.name",
                                    0,
                                ],
                            },
                            "Unknown Manager",
                        ],
                    },

                    sales: 1,
                    orders: 1,

                    managerEarnings: {
                        $multiply: [
                            "$sales",
                            MANAGER_SHARE,
                        ],
                    },
                },
            },
            {
                $sort: {
                    sales: -1,
                },
            },
            {
                $limit: 5,
            },
        ])
        .toArray();

    return result.map((store) => ({
        ...store,
        sales: roundAmount(store.sales),
        managerEarnings: roundAmount(store.managerEarnings),
    }));
};

// ============================================
// Top Selling Products
// ============================================

export const getAdminTopProducts = async () => {
    const database = getDatabase();

    const result = await database.collection("orders")
        .aggregate<TopProductResult>([
            {
                $match: {
                    "payment.status": "PAID",
                },
            },
            {
                $unwind: "$storeOrders",
            },
            {
                $unwind: "$storeOrders.items",
            },
            {
                $group: {
                    _id: "$storeOrders.items.productId",

                    name: {
                        $first: "$storeOrders.items.name",
                    },

                    image: {
                        $first: "$storeOrders.items.image",
                    },

                    unit: {
                        $first: "$storeOrders.items.unit",
                    },

                    sold: {
                        $sum: "$storeOrders.items.quantity",
                    },

                    revenue: {
                        $sum: {
                            $ifNull: [
                                "$storeOrders.items.subtotal",
                                {
                                    $multiply: [
                                        "$storeOrders.items.price",
                                        "$storeOrders.items.quantity",
                                    ],
                                },
                            ],
                        },
                    },
                },
            },
            {
                $sort: {
                    sold: -1,
                },
            },
            {
                $limit: 5,
            },
            {
                $project: {
                    _id: 1,
                    name: 1,
                    image: 1,
                    unit: 1,
                    sold: 1,
                    revenue: 1,
                },
            },
        ])
        .toArray();

    return result.map((product) => ({
        ...product,
        revenue: roundAmount(product.revenue),
    }));
};
