
import { ObjectId } from "mongodb";

import { connectDatabase, getDatabase } from "../config/database.js";
import { env } from "../config/env.js";
import { auth } from "../config/auth.js";

const seedAdmin = async () => {
    try {
        await connectDatabase();

        const database = getDatabase();

        const email = env.ADMIN_EMAIL.trim().toLowerCase();
        const password = env.ADMIN_PASSWORD;
        const name = env.ADMIN_NAME.trim();

        const existingUser = await database
            .collection("user")
            .findOne({ email });

        if (existingUser) {
            if (existingUser.role === "ADMIN") {
                console.log("Admin already exists.");
                return;
            }

            throw new Error(
                "This email already belongs to a non-admin user.",
            );
        }

        const result = await auth.api.signUpEmail({
            body: {
                name,
                email,
                password,
            },
        });

        if (!result.user?.id) {
            throw new Error("Admin account creation failed.");
        }

        const updateResult = await database
            .collection("user")
            .updateOne(
                { _id: new ObjectId(result.user.id) },
                {
                    $set: {
                        role: "ADMIN",
                        updatedAt: new Date(),
                    },
                },
            );

        if (updateResult.matchedCount !== 1) {
            throw new Error("Failed to assign ADMIN role.");
        }

        console.log("Admin created successfully.");
        console.log(`Admin email: ${email}`);
    } catch (error) {
        console.error("Admin seed failed:", error);
        process.exitCode = 1;
    }
};

seedAdmin();
