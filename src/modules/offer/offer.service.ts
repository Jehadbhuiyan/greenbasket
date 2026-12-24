import { ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { Offer } from "./offer.interface.js";

// Get active offer
export const getActiveOffer = async () => {
    const database = getDatabase();

    return database
        .collection<Offer>("offers")
        .findOne({});
};

// Create offer
export const createOffer = async (payload: {
    imageUrl: string;
    displayUrl: string;
    deleteUrl: string;
}) => {
    const database = getDatabase();

    const offersCollection =
        database.collection<Offer>("offers");

    const existingOffer = await offersCollection.findOne({});

    if (existingOffer) {
        throw new Error(
            "An offer already exists. Delete the existing offer first.",
        );
    }

    const offer: Offer = {
        imageUrl: payload.imageUrl,
        displayUrl: payload.displayUrl,
        deleteUrl: payload.deleteUrl,
        createdAt: new Date(),
    };

    const result = await offersCollection.insertOne(offer);

    return {
        ...offer,
        _id: result.insertedId,
    };
};

// Delete offer
export const deleteOffer = async (id: string) => {
    if (!ObjectId.isValid(id)) {
        return null;
    }

    const database = getDatabase();

    const offersCollection =
        database.collection<Offer>("offers");

    const result = await offersCollection.deleteOne({
        _id: new ObjectId(id),
    });

    return result.deletedCount > 0;
};