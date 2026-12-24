import { Router } from "express";
import multer from "multer";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";

import {
    createOfferController,
    deleteOfferController,
    getActiveOfferController,
} from "./offer.controller.js";

const offerRoute = Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
    },
    fileFilter: (_req, file, callback) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            callback(
                new Error("Only JPG, PNG and WEBP images are allowed."),
            );
            return;
        }

        callback(null, true);
    },
});

// Customer can get active offer
offerRoute.get("/active", getActiveOfferController);

// Admin only
offerRoute.post(
    "/",
    authenticate,
    authorize("ADMIN"),
    upload.single("image"),
    createOfferController,
);

offerRoute.delete(
    "/:id",
    authenticate,
    authorize("ADMIN"),
    deleteOfferController,
);

export default offerRoute;