
import { MongoClient, Db } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI);

let database: Db | null = null;

export const connectDatabase = async (): Promise<Db> => {
    try {
        await client.connect();

        database = client.db(env.DATABASE_NAME);

        await database.command({ ping: 1 });

        // Ensure unique category slugs
        await database.collection("categories").createIndex(
            { slug: 1 },
            {
                unique: true,
                name: "unique_category_slug",
            },
        );

        console.log("MongoDB connected successfully");

        return database;
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        throw error;
    }
};

export const getDatabase = (): Db => {
    if (!database) {
        database = client.db(env.DATABASE_NAME);
    }

    return database;
};

export { client };
