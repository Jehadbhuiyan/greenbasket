
import { MongoClient, Db } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 15000,
});

let database: Db | null = null;
let connectionPromise: Promise<Db> | null = null;

export const connectDatabase = async (): Promise<Db> => {
    if (database) {
        return database;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = (async () => {
        try {
            await client.connect();

            const db = client.db(env.DATABASE_NAME);

            await db.command({ ping: 1 });

            await db.collection("categories").createIndex(
                { slug: 1 },
                {
                    unique: true,
                    name: "unique_category_slug",
                },
            );

            database = db;

            console.log("MongoDB connected successfully");

            return db;
        } catch (error) {
            connectionPromise = null;
            database = null;

            console.error("MongoDB connection failed:", error);

            throw error;
        }
    })();

    return connectionPromise;
};

export const getDatabase = (): Db => {
    if (!database) {
        throw new Error(
            "Database is not connected. Call connectDatabase() first.",
        );
    }

    return database;
};

export { client };
