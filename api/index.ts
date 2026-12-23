import app from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";

let databaseConnection: Promise<unknown> | null = null;

export default async function handler(
    req: any,
    res: any,
) {
    if (!databaseConnection) {
        databaseConnection = connectDatabase().catch((error) => {
            databaseConnection = null;
            throw error;
        });
    }

    try {
        await databaseConnection;
        return app(req, res);
    } catch (error) {
        console.error("Database connection failed:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}