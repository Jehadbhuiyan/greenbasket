
import type { ObjectId } from "mongodb";

// ============================================
// Product Status
// ============================================

export type ProductStatus = "ACTIVE" | "INACTIVE";

// ============================================
// Product Unit
// ============================================

export type ProductUnit =
    | "KG"
    | "GRAM"
    | "LITER"
    | "ML"
    | "PIECE"
    | "PACK"
    | "DOZEN";

// ============================================
// Product Interface
// ============================================

export interface Product {
    _id?: ObjectId;

    name: string;
    description: string;

    price: number;
    discountPrice?: number | null;

    image: string;

    categoryId: ObjectId;
    storeId: ObjectId;
    managerId: string;

    // Available Stock
    stock: number;

    // Stock Reserved for Pending Payments
    reservedStock: number;

    unit: ProductUnit;

    status: ProductStatus;

    createdAt: Date;
    updatedAt: Date;
}
