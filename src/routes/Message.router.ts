import express from 'express';
import { messageController } from '../controller/Message.controller';
import authMiddleware from '../middleware/auth.middleware';
import { noCache, privateNoStore } from '../middleware/cacheControl.middleware';
import { contactRateLimiter } from '../middleware/rateLimit.middleware';

const router  = express.Router();

router.get('/' , authMiddleware , privateNoStore , messageController.getAll)
router.get('/:id' , authMiddleware , privateNoStore , messageController.getById)

router.post('/' , contactRateLimiter , noCache , messageController.create)
router.patch('/:id' , noCache , authMiddleware , messageController.update)
router.delete('/:id' , noCache , authMiddleware , messageController.delete)

export default router
