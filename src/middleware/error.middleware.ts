import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { isProduction } from '../config/env';
import { AppError } from '../utils/AppError';

const MONGO_DUPLICATE_KEY = 11000;

type NormalizedError = {
    statusCode: number;
    message: string;
    details?: unknown;
};

const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

const duplicateKeyField = (err: object): string | undefined => {
    if ('keyValue' in err && typeof err.keyValue === 'object' && err.keyValue !== null) {
        return Object.keys(err.keyValue)[0];
    }
    return undefined;
};

const isDuplicateKeyError = (err: unknown): err is object =>
    typeof err === 'object' && err !== null && 'code' in err && err.code === MONGO_DUPLICATE_KEY;

// Maps any thrown value to an HTTP status and a client-safe message (DR-2).
// Unknown errors become a generic 500; their details are logged by the caller only.
const normalizeError = (err: unknown): NormalizedError => {
    if (err instanceof AppError) {
        return { statusCode: err.statusCode, message: err.message, details: err.details };
    }

    if (err instanceof mongoose.Error.ValidationError) {
        const first = Object.values(err.errors)[0];
        return { statusCode: 400, message: first?.message ?? 'Validation failed' };
    }

    if (err instanceof mongoose.Error.CastError) {
        return { statusCode: 400, message: `Invalid ${err.path}` };
    }

    if (isDuplicateKeyError(err)) {
        const field = duplicateKeyField(err);
        return {
            statusCode: 409,
            message: field ? `${capitalize(field)} already exists` : 'Record already exists',
        };
    }

    if (err instanceof multer.MulterError) {
        return {
            statusCode: 400,
            message: err.code === 'LIMIT_FILE_SIZE' ? 'File too large' : 'Invalid upload',
        };
    }

    // express.json() raises a SyntaxError that carries the raw `body` when the JSON is malformed.
    if (err instanceof SyntaxError && 'body' in err) {
        return { statusCode: 400, message: 'Invalid JSON body' };
    }

    return { statusCode: 500, message: 'Internal Server Error' };
};

// Global error handler. Must stay the last middleware registered in server.ts.
export const errorMiddleware = (err: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
        next(err);
        return;
    }

    const { statusCode, message, details } = normalizeError(err);

    if (statusCode >= 500) {
        console.error(`${req.method} ${req.originalUrl} failed:`, err instanceof Error ? err.stack ?? err.message : err);
    } else if (!isProduction()) {
        console.warn(`${statusCode} ${req.method} ${req.originalUrl}: ${message}`);
    }

    res.status(statusCode).json({
        status: 'Unsuccessful',
        message,
        ...(details !== undefined && { details }),
    });
};

export default errorMiddleware;
