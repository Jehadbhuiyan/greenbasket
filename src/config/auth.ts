
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";

import { getDatabase, client } from "./database.js";
import { env } from "./env.js";

export const auth = betterAuth({
    appName: "GreenBasket",

    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,

    database: mongodbAdapter(getDatabase(), {
        client,
    }),

    trustedOrigins: [
        env.FRONTEND_URL,
    ],

    emailAndPassword: {
        enabled: true,
        minPasswordLength: 6,
    },

    socialProviders: {
        google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            prompt: "select_account",
            overrideUserInfoOnSignIn: true,
        },
    },

    account: {
        accountLinking: {
            enabled: true,
            trustedProviders: ["google"],
            updateUserInfoOnLink: true,
        },
    },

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

    // Cross-site cookie configuration
    advanced: {
        defaultCookieAttributes: {
            sameSite: "none",
            secure: true,
            httpOnly: true,
            partitioned: true,
        },
    },
});
