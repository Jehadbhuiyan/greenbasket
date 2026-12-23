
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    getInventoryOverview,
    getInventoryProducts,
    updateInventoryStock,
} from "./inventory.controller.js";

const inventoryRoute = Router();

// All inventory routes require Store Manager authentication
inventoryRoute.use(authenticate, authorize("STORE_MANAGER"));

// Inventory statistics
inventoryRoute.get("/overview", getInventoryOverview);

// Inventory products with search, filter and pagination
inventoryRoute.get("/products", getInventoryProducts);

// Update product stock
inventoryRoute.patch("/:id/stock", updateInventoryStock);

export default inventoryRoute;
