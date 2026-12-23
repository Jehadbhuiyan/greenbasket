
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";

import { getDatabase, client } from "./database.js";
import { env } from "./env.js";

// ============================================
// Better Auth Configuration
// ============================================

export const auth = betterAuth({
    appName: "GreenBasket",

    // Backend production URL
    baseURL: env.BETTER_AUTH_URL,

    secret: env.BETTER_AUTH_SECRET,

    // ========================================
    // Database
    // ========================================

    database: mongodbAdapter(getDatabase(), {
        client,
    }),

    // ========================================
    // Trusted Origins
    // ========================================

    trustedOrigins: [
        env.FRONTEND_URL,
    ],

    // ========================================
    // Email and Password Authentication
    // ========================================

    emailAndPassword: {
        enabled: true,
        minPasswordLength: 6,
    },

    // ========================================
    // Google Authentication
    // ========================================

    socialProviders: {
        google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            prompt: "select_account",
            overrideUserInfoOnSignIn: true,
        },
    },

    // ========================================
    // Account Linking
    // ========================================

    account: {
        accountLinking: {
            enabled: true,
            trustedProviders: ["google"],
            updateUserInfoOnLink: true,
        },
    },

    // ========================================
    // User Additional Fields
    // ========================================

    user: {
        additionalFields: {
            role: {
                type: "string",
                required: false,
                defaultValue: "CUSTOMER",
                input: false,
            },

            status: {
                type: "string",
                required: false,
                defaultValue: "ACTIVE",
                input: false,
            },
        },
    },
});
