
import { getDatabase } from "../../config/database.js";
import type { OrderStatus } from "../order/order.interface.js";

// ============================================
// Interfaces
// ============================================

export interface ManagerMonthlySales {
    year: number;
    month: number;
    sales: number;
    orders: number;
}

export interface ManagerTopProduct {
    _id: string;
    name: string;
    image: string;
    unit: string;
    sold: number;
    revenue: number;
}

export interface ManagerSalesAnalytics {
    summary: {
        totalSales: number;
        totalOrders: number;
        totalProductsSold: number;
        averageOrderValue: number;
        totalDiscount: number;
    };
    monthlySales: ManagerMonthlySales[];
    orderStatistics: Record<OrderStatus, number>;
    topProducts: ManagerTopProduct[];
}

// Raw MongoDB aggregation result
interface ManagerSalesAnalyticsAggregation {
    summary: Array<ManagerSalesAnalytics["summary"]>;
    monthlySales: ManagerMonthlySales[];
    orderStatistics: Array<{
        _id: string;
        count: number;
    }>;
    topProducts: ManagerTopProduct[];
}

// ============================================
// Get Manager Sales Analytics
// ============================================

export const getManagerSalesAnalytics = async (
    managerId: string,
): Promise<ManagerSalesAnalytics> => {
    const orders = getDatabase().collection("orders");

    const result = await orders
        .aggregate<ManagerSalesAnalyticsAggregation>([
            // Only paid orders
            {
                $match: {
                    "payment.status": "PAID",
                },
            },

            // Separate store orders
            {
                $unwind: "$storeOrders",
            },

            // Only current manager's store orders
            {
                $match: {
                    "storeOrders.managerId": managerId,
                },
            },

            // Analytics
            {
                $facet: {
                    // ====================================
                    // Summary
                    // ====================================
                    summary: [
                        {
                            $group: {
                                _id: null,

                                totalSales: {
                                    $sum: {
                                        $max: [
                                            0,
                                            {
                                                $subtract: [
                                                    "$storeOrders.subtotal",
                                                    "$storeOrders.discount",
                                                ],
                                            },
                                        ],
                                    },
                                },

                                totalOrders: {
                                    $sum: 1,
                                },

                                totalDiscount: {
                                    $sum: "$storeOrders.discount",
                                },

                                totalProductsSold: {
                                    $sum: {
                                        $sum: "$storeOrders.items.quantity",
                                    },
                                },
                            },
                        },
                        {
                            $project: {
                                _id: 0,
                                totalSales: {
                                    $round: ["$totalSales", 2],
                                },
                                totalOrders: 1,
                                totalDiscount: {
                                    $round: ["$totalDiscount", 2],
                                },
                                totalProductsSold: 1,

                                averageOrderValue: {
                                    $round: [
                                        {
                                            $cond: [
                                                {
                                                    $gt: ["$totalOrders", 0],
                                                },
                                                {
                                                    $divide: [
                                                        "$totalSales",
                                                        "$totalOrders",
                                                    ],
                                                },
                                                0,
                                            ],
                                        },
                                        2,
                                    ],
                                },
                            },
                        },
                    ],

                    // ====================================
                    // Monthly Sales
                    // ====================================
                    monthlySales: [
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
                                            0,
                                            {
                                                $subtract: [
                                                    "$storeOrders.subtotal",
                                                    "$storeOrders.discount",
                                                ],
                                            },
                                        ],
                                    },
                                },

                                orders: {
                                    $sum: 1,
                                },
                            },
                        },
                        {
                            $project: {
                                _id: 0,
                                year: "$_id.year",
                                month: "$_id.month",
                                sales: {
                                    $round: ["$sales", 2],
                                },
                                orders: 1,
                            },
                        },
                        {
                            $sort: {
                                year: 1,
                                month: 1,
                            },
                        },
                    ],

                    // ====================================
                    // Order Statistics
                    // ====================================
                    orderStatistics: [
                        {
                            $group: {
                                _id: "$storeOrders.status",
                                count: {
                                    $sum: 1,
                                },
                            },
                        },
                    ],

                    // ====================================
                    // Top 5 Products
                    // ====================================
                    topProducts: [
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
                                    $sum: "$storeOrders.items.subtotal",
                                },
                            },
                        },
                        {
                            $project: {
                                _id: {
                                    $toString: "$_id",
                                },
                                name: 1,
                                image: 1,
                                unit: 1,
                                sold: 1,
                                revenue: {
                                    $round: ["$revenue", 2],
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
                    ],
                },
            },
        ])
        .toArray();

    // ============================================
    // Default Summary
    // ============================================

    const data = result[0];

    const summary = data?.summary?.[0] ?? {
        totalSales: 0,
        totalOrders: 0,
        totalProductsSold: 0,
        averageOrderValue: 0,
        totalDiscount: 0,
    };

    // ============================================
    // Default Order Statistics
    // ============================================

    const statusCounts: Record<OrderStatus, number> = {
        PENDING: 0,
        CONFIRMED: 0,
        PROCESSING: 0,
        SHIPPED: 0,
        DELIVERED: 0,
        CANCELLED: 0,
    };

    for (const item of data?.orderStatistics ?? []) {
        const status = item._id as OrderStatus;

        if (status in statusCounts) {
            statusCounts[status] = item.count;
        }
    }

    // ============================================
    // Final Response
    // ============================================

    return {
        summary,
        monthlySales: data?.monthlySales ?? [],
        orderStatistics: statusCounts,
        topProducts: data?.topProducts ?? [],
    };
};
