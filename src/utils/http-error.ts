/**
 * Error carrying an HTTP status code. Services throw it; `commonErrorHandler`
 * turns it into a JSON response `{ message, details? }` with that status.
 */
export class HttpError extends Error {
    readonly statusCode: number;
    readonly details: unknown;

    constructor(statusCode: number, message: string, details?: unknown) {
        super(message);
        this.name = "HttpError";
        this.statusCode = statusCode;
        this.details = details;
    }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
export const unauthorized = (message: string) => new HttpError(401, message);
export const forbidden = (message: string) => new HttpError(403, message);
export const notFound = (message: string) => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);
