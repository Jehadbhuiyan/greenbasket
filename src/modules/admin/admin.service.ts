
import { ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { AdminUserQuery } from "./admin.validation.js";
import type { UpdateAdminUserStatus } from "./admin.validation.js";

// ============================================
// Admin Dashboard Statistics
// ============================================

interface RevenueSummary {
    _id: null;
    totalSales: number;
}

export const getAdminDashboardStats = async () => {
    const database = getDatabase();

    const [
        totalCustomers,
        totalManagers,
        totalStores,
        totalProducts,
        totalOrders,
        revenueResult,
    ] = await Promise.all([
        database.collection("user").countDocuments({
            role: "CUSTOMER",
        }),

        database.collection("user").countDocuments({
            role: "STORE_MANAGER",
        }),

        database.collection("stores").countDocuments(),

        database.collection("products").countDocuments(),

        database.collection("orders").countDocuments(),

        database.collection("orders")
            .aggregate<RevenueSummary>([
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
                    },
                },
            ])
            .toArray(),
    ]);

    const totalSales = revenueResult[0]?.totalSales ?? 0;

    const adminCommission = totalSales * 0.05;
    const managerEarnings = totalSales * 0.95;

    const roundAmount = (amount: number) =>
        Math.round((amount + Number.EPSILON) * 100) / 100;

    return {
        totalCustomers,
        totalManagers,
        totalStores,
        totalProducts,
        totalOrders,
        totalSales: roundAmount(totalSales),
        adminCommission: roundAmount(adminCommission),
        managerEarnings: roundAmount(managerEarnings),
    };
};

// ============================================
// Admin User Management - Get All Users
// ============================================


export const getAdminUsers = async (query: AdminUserQuery) => {
    const database = getDatabase();

    const { search, role, status, page, limit } = query;

    const filter: Record<string, unknown> = {
        role: role ?? { $in: ["CUSTOMER", "STORE_MANAGER"] },
    };

    const conditions: Record<string, unknown>[] = [];

    if (search) {
        const escapedSearch = search.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&",
        );

        conditions.push({
            $or: [
                { name: { $regex: escapedSearch, $options: "i" } },
                { email: { $regex: escapedSearch, $options: "i" } },
            ],
        });
    }

    if (status === "ACTIVE") {
        conditions.push({
            $or: [
                { status: "ACTIVE" },
                { status: { $exists: false } },
            ],
        });
    } else if (status === "BLOCKED") {
        conditions.push({ status: "BLOCKED" });
    }

    if (conditions.length > 0) {
        filter.$and = conditions;
    }

    const skip = (page - 1) * limit;

    const [users, totalUsers] = await Promise.all([
        database.collection("user")
            .find(filter)
            .project({
                name: 1,
                email: 1,
                image: 1,
                role: 1,
                status: 1,
                createdAt: 1,
            })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .toArray(),

        database.collection("user").countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalUsers / limit);

    return {
        users: users.map((user) => ({
            _id: user._id?.toString(),
            name: user.name,
            email: user.email,
            image: user.image ?? null,
            role: user.role,
            status: user.status ?? "ACTIVE",
            createdAt: user.createdAt,
        })),
        pagination: {
            currentPage: page,
            limit,
            totalUsers,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
        },
    };
};





// ============================================
// Admin - Update User Status
// ============================================

export const updateAdminUserStatus = async (
    userId: string,
    status: UpdateAdminUserStatus["status"],
) => {
    const database = getDatabase();

    if (!ObjectId.isValid(userId)) {
        return null;
    }

    const result = await database.collection("user").updateOne(
        {
            _id: new ObjectId(userId),
            role: { $in: ["CUSTOMER", "STORE_MANAGER"] },
        },
        {
            $set: {
                status,
                updatedAt: new Date(),
            },
        },
    );

    if (result.matchedCount === 0) {
        return null;
    }

    const updatedUser = await database.collection("user").findOne(
        { _id: new ObjectId(userId) },
        {
            projection: {
                name: 1,
                email: 1,
                image: 1,
                role: 1,
                status: 1,
                updatedAt: 1,
            },
        },
    );

    return updatedUser
        ? {
            _id: updatedUser._id.toString(),
            name: updatedUser.name,
            email: updatedUser.email,
            image: updatedUser.image ?? null,
            role: updatedUser.role,
            status: updatedUser.status,
            updatedAt: updatedUser.updatedAt,
        }
        : null;
};
