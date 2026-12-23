
import dotenv from "dotenv";

dotenv.config();

const requiredEnv = [
    "PORT",
    "MONGODB_URI",
    "DATABASE_NAME",
    "FRONTEND_URL",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "ADMIN_EMAIL",
    "ADMIN_PASSWORD",
    "ADMIN_NAME",
    "IMAGEBB_API_KEY",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "GEMINI_API_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
];

for (const key of requiredEnv) {
    if (!process.env[key]?.trim()) {
        throw new Error(`Missing environment variable: ${key}`);
    }
}

const port = Number(process.env.PORT);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid port number");
}

const stripeCurrency = (
    process.env.STRIPE_CURRENCY || "bdt"
).trim().toLowerCase();

if (!/^[a-z]{3}$/.test(stripeCurrency)) {
    throw new Error("STRIPE_CURRENCY must be a 3-letter currency code");
}

export const env = {
    PORT: port,

    MONGODB_URI: process.env.MONGODB_URI!,
    DATABASE_NAME: process.env.DATABASE_NAME!,
    FRONTEND_URL: process.env.FRONTEND_URL!,

    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET!,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL!,

    ADMIN_EMAIL: process.env.ADMIN_EMAIL!,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD!,
    ADMIN_NAME: process.env.ADMIN_NAME!,

    IMAGEBB_API_KEY: process.env.IMAGEBB_API_KEY!,

    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY!,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
    STRIPE_CURRENCY: stripeCurrency,

    GEMINI_API_KEY: process.env.GEMINI_API_KEY!,

    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID!,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET!,
};
