
import { Router } from "express";
import multer from "multer";


import {
    registerUser,
    loginUser,
    updateUserProfile,
} from "./auth.controller.js";

import { authenticate } from "../../middlewares/auth.middleware.js";

const authRoute = Router();

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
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

// Registration with optional profile image
authRoute.post(
    "/register",
    upload.single("image"),
    registerUser,
);

// Login
authRoute.post("/login", loginUser);
// Update User Profile
authRoute.patch(
    "/profile",
    authenticate,
    upload.single("image"),
    updateUserProfile,
);

export default authRoute;
