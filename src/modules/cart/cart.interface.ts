
import type { ObjectId } from "mongodb";

export interface CartItem {
    productId: ObjectId;
    quantity: number;
    addedAt: Date;
}

export interface Cart {
    _id?: ObjectId;
    userId: string;
    items: CartItem[];
    createdAt: Date;
    updatedAt: Date;
}

