
import type { ObjectId } from "mongodb";

export type InventoryStatus =
    | "ALL"
    | "IN_STOCK"
    | "LOW_STOCK"
    | "OUT_OF_STOCK";

export interface InventoryOverview {
    totalProducts: number;
    totalStock: number;
    lowStock: number;
    outOfStock: number;
}

export interface InventoryQuery {
    search?: string;
    status?: InventoryStatus;
    page?: number;
    limit?: number;
}

export interface UpdateStockPayload {
    stock: number;
}

export interface InventoryProduct {
    _id: ObjectId;
    name: string;
    description: string;
    price: number;
    discountPrice?: number | null;
    image: string;
    categoryId: ObjectId;
    storeId: ObjectId;
    managerId: string;
    stock: number;
    unit: string;
    status: "ACTIVE" | "INACTIVE";
    createdAt: Date;
    updatedAt: Date;
}

export interface InventoryPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}
