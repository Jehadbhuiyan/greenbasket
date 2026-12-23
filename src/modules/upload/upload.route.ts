
import { Router } from "express";
import multer from "multer";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { uploadImage } from "./upload.controller.js";

const uploadRoute = Router();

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

// Public image upload for registration
uploadRoute.post(
    "/register-image",
    upload.single("image"),
    uploadImage,
);

// Protected image upload for logged-in users
uploadRoute.post(
    "/image",
    authenticate,
    upload.single("image"),
    uploadImage,
);

export default uploadRoute;
