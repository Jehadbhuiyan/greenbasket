
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    addProductToCart,
    getMyCartController,
    updateCartItemController,
    removeCartItemController,
} from "./cart.controller.js";

const cartRoute = Router();

// All Cart Routes Require Customer Authentication
cartRoute.use(authenticate, authorize("CUSTOMER"));

// Get My Cart
cartRoute.get("/", getMyCartController);

// Add Product to Cart
cartRoute.post("/items", addProductToCart);

// Update Cart Item Quantity
cartRoute.patch("/items/:productId", updateCartItemController);

// Remove Product from Cart
cartRoute.delete("/items/:productId", removeCartItemController);

export default cartRoute;
