import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { badRequest } from "../utils/http-error.js";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase() || ".jpg";
        callback(null, `${req.user.id}-${Date.now()}${extension}`);
    },
});

/** Accepts one JPEG/PNG/WebP image (max 5 MB) in the given form field. */
export const uploadImage = (field: string) =>
    multer({
        storage,
        limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
        fileFilter: (_req, file, callback) => {
            if (ALLOWED_TYPES.has(file.mimetype)) {
                callback(null, true);
            } else {
                callback(badRequest("Only JPEG, PNG or WebP images are allowed"));
            }
        },
    }).single(field);
