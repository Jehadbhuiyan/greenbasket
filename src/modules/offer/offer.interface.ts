import type { ObjectId } from "mongodb";

export interface Offer {
    _id?: ObjectId;
    imageUrl: string;
    displayUrl: string;
    deleteUrl: string;
    createdAt: Date;
}