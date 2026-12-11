import { ExpressHandler } from "../types/express";

const notFoundMiddleware:ExpressHandler = (req , res)=>{
    res.status(404).json({
        status:'Unsuccessful',
        message:`Route ${req.originalUrl} not found`
    })
};

export default notFoundMiddleware
