import multer from "multer";
import { badRequest } from "../utils/http-error.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Files are kept in memory and then sent to Cloudinary (see services/cloudinary.service.ts).
const storage = multer.memoryStorage();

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
