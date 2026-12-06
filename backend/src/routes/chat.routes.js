/**
 * Chat Routes for Midiscanai
 * Provides real-time SSE streaming chat grounded in the active medical report.
 */

import express from 'express';
import { streamChat } from '../controllers/chat.controller.js';
import { generalLimiter } from '../middleware/rateLimiter.middleware.js';

const router = express.Router();

router.post('/', generalLimiter, streamChat);

export default router;
