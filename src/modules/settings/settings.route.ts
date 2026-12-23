
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    getGlobalSettings,
    updateGlobalSettings,
} from "./settings.controller.js";

const settingsRoute = Router();

// Public: Get Global Settings
settingsRoute.get("/", getGlobalSettings);

// Admin: Update Global Settings
settingsRoute.patch(
    "/",
    authenticate,
    authorize("ADMIN"),
    updateGlobalSettings,
);

export default settingsRoute;
