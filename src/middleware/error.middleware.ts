import type { Request, Response, NextFunction } from 'express'
import multer from 'multer';
import mongoose from 'mongoose';
import { HttpError } from '../utils/http-error.js';

export function commonErrorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
    if (err instanceof HttpError) {
        res.status(err.statusCode).json(err.details === undefined ? { message: err.message } : { message: err.message, details: err.details });
        return;
    }
    if (err instanceof multer.MulterError) {
        res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message });
        return;
    }
    if (err instanceof mongoose.Error.ValidationError) {
        res.status(400).json({ message: 'Invalid request data', details: Object.keys(err.errors) });
        return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ message: 'Invalid JSON body' });
        return;
    }
    if (err instanceof Error) {
        switch (err.message) {
            case 'Category Not Found':
                res.status(404).json({ message: err.message });
                break;
            case 'Category ID already exists':
                 res.status(409).json({ message: err.message });
                break;
            case 'Invalid request data':
                 res.status(400).json({ message: err.message });
                break;
            default:
                 console.error(err);
                 res.status(500).json({ message: "Internal Server Error" });
                break;
        }
       
    } else {
        res.status(500).json({ message: "Internal Server Error" });
    }
}
