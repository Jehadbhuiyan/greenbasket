
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { getMyStore } from "./store.controller.js";

const storeRoute = Router();

// Get logged-in Store Manager's own store
storeRoute.get(
    "/my-store",
    authenticate,
    authorize("STORE_MANAGER"),
    getMyStore,
);

export default storeRoute;
