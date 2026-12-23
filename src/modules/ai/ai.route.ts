
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { chatWithAIController } from "./ai.controller.js";

const aiRoute = Router();

// Protected AI Chat API
aiRoute.post(
    "/chat",
    authenticate,
    chatWithAIController,
);

export default aiRoute;
