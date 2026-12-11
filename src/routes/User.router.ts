import express from "express";
import { userController } from "../controller/User.controller";
import { optionalAuthMiddleware } from "../middleware/auth.middleware";
import { loginRateLimiter, registerRateLimiter } from "../middleware/rateLimit.middleware";

const router = express.Router();

router.post('/register' , registerRateLimiter , optionalAuthMiddleware , userController.register);
router.post('/login', loginRateLimiter , userController.login);


export default router
