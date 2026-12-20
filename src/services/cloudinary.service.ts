import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

// Configured lazily so the .env values are already loaded when it runs.
// Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.
const configure = () => {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME ?? "",
        api_key: process.env.CLOUDINARY_API_KEY ?? "",
        api_secret: process.env.CLOUDINARY_API_SECRET ?? "",
        secure: true,
    });
};

/** Uploads an image buffer to Cloudinary and returns its permanent https URL. */
export const uploadImageBuffer = (buffer: Buffer, folder: string, publicId: string): Promise<string> =>
    new Promise((resolve, reject) => {
        configure();
        const stream = cloudinary.uploader.upload_stream(
            { folder, public_id: publicId, resource_type: "image" },
            (error, result) => {
                if (error || !result) {
                    reject(error ?? new Error("Cloudinary upload failed"));
                } else {
                    resolve(result.secure_url);
                }
            },
        );
        stream.end(buffer);
    });

/**
 * Uploads identity and bank documents. "authenticated" assets are only served
 * through the signed URL returned here, and the random id cannot be guessed.
 */
export const uploadPrivateImage = (buffer: Buffer, folder: string): Promise<string> =>
    new Promise((resolve, reject) => {
        configure();
        const stream = cloudinary.uploader.upload_stream(
            { folder, public_id: randomUUID(), resource_type: "image", type: "authenticated" },
            (error, result) => {
                if (error || !result) {
                    reject(error ?? new Error("Cloudinary upload failed"));
                } else {
                    resolve(result.secure_url);
                }
            },
        );
        stream.end(buffer);
    });
