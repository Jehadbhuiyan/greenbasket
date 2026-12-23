
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    createCategory,
    getAllCategories,
    getAllCategoriesForAdmin,
    updateCategory,
    deleteCategory,
} from "./category.controller.js";

const categoryRoute = Router();

// Public: Get all active categories
categoryRoute.get("/", getAllCategories);

// Admin: Get all categories (Active + Inactive)
categoryRoute.get(
    "/manage",
    authenticate,
    authorize("ADMIN"),
    getAllCategoriesForAdmin,
);

// Admin: Create category
categoryRoute.post(
    "/",
    authenticate,
    authorize("ADMIN"),
    createCategory,
);

// Admin: Update category
categoryRoute.patch(
    "/:id",
    authenticate,
    authorize("ADMIN"),
    updateCategory,
);

// Admin: Delete category
categoryRoute.delete(
    "/:id",
    authenticate,
    authorize("ADMIN"),
    deleteCategory,
);

export default categoryRoute;
