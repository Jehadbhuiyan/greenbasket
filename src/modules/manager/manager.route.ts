
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    getManagerSalesAnalyticsController,
} from "./manager.controller.js";

const managerRoute = Router();

// Manager Sales Analytics
managerRoute.get(
    "/sales-analytics",
    authenticate,
    authorize("STORE_MANAGER"),
    getManagerSalesAnalyticsController,
);

export default managerRoute;
