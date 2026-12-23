
import { ObjectId } from "mongodb";

import { getDatabase } from "../../config/database.js";

import type {
    Order,
    OrderStatus,
} from "../order/order.interface.js";

// ============================================
// Types
// ============================================

interface GetAdminOrdersParams {
    page: number;
    limit: number;
    search?: string;
    status?: OrderStatus;
    includeAllStatuses?: boolean;
}

const ACTIVE_STATUSES: OrderStatus[] = [
    "PENDING",
    "PROCESSING",
    "SHIPPED",
];

// ============================================
// Get All Admin Orders
// ============================================

export const getAdminOrders = async ({
    page,
    limit,
    search,
    status,
    includeAllStatuses = false,
}: GetAdminOrdersParams) => {
    const orders = getDatabase().collection<Order>("orders");

    const skip = (page - 1) * limit;

    // Default behavior remains unchanged.
    // Only includeAllStatuses=true returns every status.
    const match: Record<string, unknown> = {
        status: status
            ? status
            : includeAllStatuses
                ? { $exists: true }
                : { $in: ACTIVE_STATUSES },
    };

    if (search?.trim()) {
        const escapedSearch = search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        const searchRegex = {
            $regex: escapedSearch,
            $options: "i",
        };

        match.$or = [
            { orderNumber: searchRegex },
            { "deliveryAddress.fullName": searchRegex },
            { "deliveryAddress.phone": searchRegex },
        ];
    }

    const result = await orders.aggregate([
        {
            $facet: {
                orders: [
                    { $match: match },
                    { $sort: { createdAt: -1, _id: -1 } },
                    { $skip: skip },
                    { $limit: limit },
                ],

                total: [
                    { $match: match },
                    { $count: "count" },
                ],

                // Existing active order statistics remain unchanged.
                stats: [
                    {
                        $match: {
                            status: { $in: ACTIVE_STATUSES },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            totalActive: { $sum: 1 },
                            pending: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "PENDING"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            processing: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "PROCESSING"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            shipped: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "SHIPPED"] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                        },
                    },
                ],
            },
        },
    ]).toArray();

    const data = result[0] as {
        orders: Order[];
        total: { count: number }[];
        stats: {
            totalActive: number;
            pending: number;
            processing: number;
            shipped: number;
        }[];
    } | undefined;

    const totalOrders = data?.total[0]?.count ?? 0;

    const stats = data?.stats[0] ?? {
        totalActive: 0,
        pending: 0,
        processing: 0,
        shipped: 0,
    };

    return {
        orders: data?.orders ?? [],
        stats,
        pagination: {
            currentPage: page,
            limit,
            totalOrders,
            totalPages: Math.ceil(totalOrders / limit),
            hasNextPage: page * limit < totalOrders,
            hasPreviousPage: page > 1,
        },
    };
};

// ============================================
// Get Admin Order By ID
// ============================================

export const getAdminOrderById = async (
    orderId: ObjectId,
): Promise<Order | null> => {
    const orders = getDatabase().collection<Order>("orders");

    return orders.findOne({ _id: orderId });
};
