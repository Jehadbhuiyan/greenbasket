
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";

import type { AdminCommissionQuery } from "./admin.commission.validation.js";

// ============================================
// Constants
// ============================================

const COMMISSION_RATE = 0.05;
const MANAGER_SHARE = 0.95;

const DEFAULT_PAGE_SIZE = 10;

const roundAmount = (amount: number): number =>
    Math.round((amount + Number.EPSILON) * 100) / 100;

// ============================================
// Commission Calculation Helper
// ============================================

const getCommissionBreakdown = (sales: number) => {
    const commission = sales * COMMISSION_RATE;

    const managerEarning = sales * MANAGER_SHARE;

    return {
        sales: roundAmount(sales),
        commission: roundAmount(commission),
        managerEarning: roundAmount(managerEarning),
    };
};

// ============================================
// Commission Query Types
// ============================================

interface CommissionSummary {
    _id: null;
    totalSales: number;
    paidSales: number;
    pendingSales: number;
}



// ============================================
// Admin Commission Summary
// ============================================

export const getAdminCommissionSummary = async () => {
    const database = getDatabase();

    const orders = database.collection("orders");

    const result = await orders.aggregate<CommissionSummary>([
        {
            $match: {
                "payment.status": {
                    $in: ["PAID", "PENDING"],
                },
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

                paidSales: {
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
                                            "$storeOrders.subtotal",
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

                pendingSales: {
                    $sum: {
                        $cond: [
                            {
                                $eq: [
                                    "$payment.status",
                                    "PENDING",
                                ],
                            },
                            {
                                $max: [
                                    {
                                        $subtract: [
                                            "$storeOrders.subtotal",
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
    ]).toArray();

    const sales = result[0];

    const totalSales = sales?.totalSales ?? 0;
    const paidSales = sales?.paidSales ?? 0;
    const pendingSales = sales?.pendingSales ?? 0;

    return {
        totalSales: roundAmount(totalSales),

        totalCommission: roundAmount(
            totalSales * COMMISSION_RATE,
        ),

        totalManagerEarnings: roundAmount(
            totalSales * MANAGER_SHARE,
        ),

        paidCommission: roundAmount(
            paidSales * COMMISSION_RATE,
        ),

        pendingCommission: roundAmount(
            pendingSales * COMMISSION_RATE,
        ),
    };
};



// ============================================
// Store-wise Commission Breakdown
// ============================================

interface StoreCommissionResult {
    _id: ObjectId;
    storeName: string;
    managerId: string;
    orders: number;
    sales: number;
    commission: number;
    managerEarning: number;
}
export const getAdminStoreCommissionBreakdown = async () => {
    const database = getDatabase();

    const result = await database.collection("orders")
        .aggregate<StoreCommissionResult>([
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

                    orders: {
                        $sum: 1,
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
                    store: "$storeName",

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

                    orders: 1,
                    sales: 1,

                    commission: {
                        $multiply: [
                            "$sales",
                            COMMISSION_RATE,
                        ],
                    },

                    managerEarning: {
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
        ])
        .toArray();

    return result.map((store) => ({
        ...store,
        sales: roundAmount(store.sales),
        commission: roundAmount(store.commission),
        managerEarning: roundAmount(store.managerEarning),
    }));
};




interface OrderCommissionResult {
    _id: ObjectId;
    orderNumber: string;
    storeId: ObjectId;
    store: string;
    managerId: string;
    manager: string;
    date: Date;
    productAmount: number;
    commission: number;
    managerEarning: number;
    status: string;
}


export const getAdminOrderCommissionHistory = async (
    query: AdminCommissionQuery,
) => {
    const database = getDatabase();

    const orders = database.collection("orders");

    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;

    const match: Record<string, unknown> = {
        "payment.status": "PAID",
    };

    if (query.startDate || query.endDate) {
        const dateFilter: Record<string, Date> = {};

        if (query.startDate) {
            dateFilter.$gte = new Date(
                `${query.startDate}T00:00:00.000Z`,
            );
        }

        if (query.endDate) {
            dateFilter.$lt = new Date(
                new Date(`${query.endDate}T00:00:00.000Z`).getTime()
                + 24 * 60 * 60 * 1000,
            );
        }

        match["payment.paidAt"] = dateFilter;
    }

    const pipeline = [
        {
            $match: match,
        },
        {
            $unwind: "$storeOrders",
        },
        ...(query.storeId
            ? [
                {
                    $match: {
                        "storeOrders.storeId": new ObjectId(
                            query.storeId,
                        ),
                    },
                },
            ]
            : []),
        {
            $lookup: {
                from: "user",
                let: {
                    managerId: "$storeOrders.managerId",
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
                as: "managerInfo",
            },
        },
        {
            $project: {
                _id: "$_id",
                orderNumber: 1,
                storeId: "$storeOrders.storeId",
                store: "$storeOrders.storeName",

                managerId: "$storeOrders.managerId",

                manager: {
                    $ifNull: [
                        {
                            $arrayElemAt: [
                                "$managerInfo.name",
                                0,
                            ],
                        },
                        "Unknown Manager",
                    ],
                },

                date: "$payment.paidAt",

                productAmount: {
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

                status: "$payment.status",
            },
        },
        {
            $addFields: {
                commission: {
                    $multiply: [
                        "$productAmount",
                        COMMISSION_RATE,
                    ],
                },

                managerEarning: {
                    $multiply: [
                        "$productAmount",
                        MANAGER_SHARE,
                    ],
                },
            },
        },
        {
            $match: query.search
                ? {
                    $or: [
                        {
                            orderNumber: {
                                $regex: query.search,
                                $options: "i",
                            },
                        },
                        {
                            store: {
                                $regex: query.search,
                                $options: "i",
                            },
                        },
                        {
                            manager: {
                                $regex: query.search,
                                $options: "i",
                            },
                        },
                    ],
                }
                : {},
        },
        {
            $sort: {
                date: -1,
            },
        },
    ];

    const [records, totalResult] = await Promise.all([
        orders.aggregate<OrderCommissionResult>([
            ...pipeline,
            {
                $skip: (page - 1) * limit,
            },
            {
                $limit: limit,
            },
        ]).toArray(),

        orders.aggregate<{ total: number }>([
            ...pipeline,
            {
                $count: "total",
            },
        ]).toArray(),
    ]);

    const totalRecords = totalResult[0]?.total ?? 0;

    return {
        records: records.map((order) => ({
            ...order,
            productAmount: roundAmount(order.productAmount),
            commission: roundAmount(order.commission),
            managerEarning: roundAmount(order.managerEarning),
        })),

        pagination: {
            currentPage: page,
            limit,
            totalRecords,
            totalPages: Math.ceil(totalRecords / limit),
        },
    };
};



// ============================================
// Monthly Commission History
// ============================================

interface MonthlyCommissionResult {
    _id: {
        year: number;
        month: number;
    };
    commission: number;
    sales: number;
}

export const getAdminMonthlyCommissionHistory = async (
    year?: number,
) => {
    const database = getDatabase();

    const match: Record<string, unknown> = {
        "payment.status": "PAID",
        "payment.paidAt": {
            $type: "date",
        },
    };

    if (year) {
        match["payment.paidAt"] = {
            $gte: new Date(Date.UTC(year, 0, 1)),
            $lt: new Date(Date.UTC(year + 1, 0, 1)),
        };
    }

    const result = await database.collection("orders")
        .aggregate<MonthlyCommissionResult>([
            {
                $match: match,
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
                $project: {
                    _id: 1,
                    sales: 1,
                    commission: {
                        $multiply: [
                            "$sales",
                            COMMISSION_RATE,
                        ],
                    },
                },
            },
            {
                $sort: {
                    "_id.year": 1,
                    "_id.month": 1,
                },
            },
        ])
        .toArray();

    return result.map((item) => ({
        year: item._id.year,
        month: item._id.month,
        sales: roundAmount(item.sales),
        commission: roundAmount(item.commission),
    }));
};
