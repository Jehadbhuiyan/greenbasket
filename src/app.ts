
import express, {
    type ErrorRequestHandler,
} from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";

import { authenticate } from "./middlewares/auth.middleware.js";
import { authorize } from "./middlewares/role.middleware.js";

import { env } from "./config/env.js";
import { auth } from "./config/auth.js";
import { connectDatabase } from "./config/database.js";

import authRoute from "./modules/auth/auth.route.js";
import storeRoute from "./modules/store/store.route.js";
import categoryRoute from "./modules/category/category.route.js";
import uploadRoute from "./modules/upload/upload.route.js";
import productRoute from "./modules/product/product.route.js";
import inventoryRoute from "./modules/inventory/inventory.route.js";
import cartRoute from "./modules/cart/cart.route.js";
import couponRoute from "./modules/coupon/coupon.route.js";
import orderRoute from "./modules/order/order.routes.js";
import adminRoute from "./modules/admin/admin.route.js";
import settingsRoute from "./modules/settings/settings.route.js";
import managerRoute from "./modules/manager/manager.route.js";
import aiRoute from "./modules/ai/ai.route.js";

// ============================================
// Express Application
// ============================================

const app = express();

// ============================================
// Database Connection Cache
// ============================================

let databaseConnection: Promise<unknown> | null = null;

const ensureDatabaseConnection = async (): Promise<void> => {
    if (!databaseConnection) {
        databaseConnection = connectDatabase().catch((error) => {
            databaseConnection = null;
            throw error;
        });
    }

    await databaseConnection;
};

// ============================================
// CORS Configuration
// ============================================

app.use(
    cors({
        origin: env.FRONTEND_URL,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    }),
);

// ============================================
// Health Check
// ============================================

app.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "GreenBasket Backend is running!",
    });
});

// ============================================
// Database Connection Middleware
// ============================================

app.use("/api", async (_req, _res, next) => {
    try {
        await ensureDatabaseConnection();
        next();
    } catch (error) {
        next(error);
    }
});

// ============================================
// Better Auth Handler
// ============================================

app.all("/api/auth/*splat", toNodeHandler(auth));

// ============================================
// Stripe Webhook Raw Body Parser
// ============================================

app.use(
    "/api/orders/webhook",
    express.raw({
        type: "application/json",
    }),
);

// ============================================
// General Body Parsers
// ============================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================
// API Routes
// ============================================

app.use("/api", authRoute);

app.use("/api/stores", storeRoute);
app.use("/api/categories", categoryRoute);
app.use("/api/upload", uploadRoute);
app.use("/api/products", productRoute);
app.use("/api/inventory", inventoryRoute);
app.use("/api/cart", cartRoute);
app.use("/api/coupons", couponRoute);
app.use("/api/orders", orderRoute);

app.use("/api/store", storeRoute);
app.use("/api/admin", adminRoute);
app.use("/api/settings", settingsRoute);
app.use("/api/manager", managerRoute);
app.use("/api/ai", aiRoute);

// ============================================
// Protected Test Route
// ============================================

app.get(
    "/api/test/protected",
    authenticate,
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "You are authenticated",
            user: req.user,
        });
    },
);

// ============================================
// Store Manager Only Test Route
// ============================================

app.get(
    "/api/test/manager",
    authenticate,
    authorize("STORE_MANAGER"),
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "Welcome Store Manager",
            user: req.user,
        });
    },
);

// ============================================
// API 404 Handler
// ============================================

app.use("/api", (_req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found",
    });
});

// ============================================
// Global Error Handler
// ============================================

const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next,
) => {
    console.error("Application error:", error);

    if (res.headersSent) {
        return;
    }

    res.status(500).json({
        success: false,
        message: "Internal server error",
    });
};

app.use(errorHandler);

// ============================================
// Export Express Application
// ============================================

export default app;
