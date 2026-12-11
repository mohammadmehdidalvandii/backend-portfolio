import {verifyToken} from '../utils/Auth';
import { ExpressHandler } from "../types/express";

const BEARER_PATTERN = /^Bearer ([^\s]+)$/i;

const authMiddleware:ExpressHandler = (req , res , next)=>{
    const header = req.headers['authorization'];
    if(!header){
        return res.status(401).json({
            status:'Unsuccessful',
            message:'No token provided'
        });
    }

    const match = BEARER_PATTERN.exec(header);
    if(!match){
        return res.status(401).json({
            status:'Unsuccessful',
            message:'Invalid token format'
        })
    }

    const payload = verifyToken(match[1]);
    const userId = typeof payload === 'object' ? payload.data?._id : undefined;
    if(typeof userId !== 'string' || userId.length === 0){
        return res.status(401).json({
            status:'Unsuccessful',
            message:'Invalid or expired token'
        })
    };

    req.user = { _id: userId };
    next()
}

// Lets a route accept either no token or a valid token. A malformed or invalid
// token still gets a 401; only a completely absent Authorization header passes through.
export const optionalAuthMiddleware:ExpressHandler = (req , res , next)=>{
    if(!req.headers['authorization']){
        return next();
    }
    return authMiddleware(req , res , next);
}

export default authMiddleware
