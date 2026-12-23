
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    createProduct,
    getMyProducts,
    updateProduct,
    updateProductStatus,
    deleteProduct,
    getPublicProductsController,
    getPublicProductByIdController,
} from "./product.controller.js";

const productRoute = Router();

// Public Routes
productRoute.get("/", getPublicProductsController);

// Protected Routes - Store Manager
productRoute.get(
    "/my-products",
    authenticate,
    authorize("STORE_MANAGER"),
    getMyProducts,
);

productRoute.post(
    "/",
    authenticate,
    authorize("STORE_MANAGER"),
    createProduct,
);

// Public Dynamic Route
productRoute.get("/:id", getPublicProductByIdController);

// Protected Dynamic Routes
productRoute.patch(
    "/:id/status",
    authenticate,
    authorize("STORE_MANAGER"),
    updateProductStatus,
);

productRoute.patch(
    "/:id",
    authenticate,
    authorize("STORE_MANAGER"),
    updateProduct,
);

productRoute.delete(
    "/:id",
    authenticate,
    authorize("STORE_MANAGER"),
    deleteProduct,
);

export default productRoute;
