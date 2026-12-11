import { rateLimit, RateLimitExceededEventHandler } from 'express-rate-limit';

const MINUTE = 60 * 1000;

const tooManyRequests:RateLimitExceededEventHandler = (_req , res)=>{
    res.status(429).json({
        status:'Unsuccessful',
        message:'Too many requests, try again later'
    });
};

const createLimiter = (options:{windowMs:number; limit:number; skipSuccessfulRequests?:boolean})=>{
    return rateLimit({
        ...options,
        standardHeaders:'draft-7',
        legacyHeaders:false,
        handler:tooManyRequests,
    });
};

// 5 failed login attempts per 15 minutes per IP; successful logins are not counted.
export const loginRateLimiter = createLimiter({
    windowMs:15 * MINUTE,
    limit:5,
    skipSuccessfulRequests:true,
});

// Public contact form: 5 submissions per hour per IP.
export const contactRateLimiter = createLimiter({
    windowMs:60 * MINUTE,
    limit:5,
});

// Registration: 10 requests per hour per IP (in addition to the admin-only rule).
export const registerRateLimiter = createLimiter({
    windowMs:60 * MINUTE,
    limit:10,
});

// Global guard for every /api route: 300 requests per 15 minutes per IP.
export const apiRateLimiter = createLimiter({
    windowMs:15 * MINUTE,
    limit:300,
});
