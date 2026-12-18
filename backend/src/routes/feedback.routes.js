/**
 * feedback.routes.js
 * Routes for Section 3 Validation Metrics & Post-Analysis User Feedback.
 */

import express from 'express';
import {
  getValidationMetrics,
  recordValidationMetric,
  getFeedback,
  submitFeedback
} from '../controllers/feedback.controller.js';
import { generalLimiter } from '../middleware/rateLimiter.middleware.js';

export const feedbackRouter = express.Router();
feedbackRouter.get('/', generalLimiter, getFeedback);
feedbackRouter.post('/', generalLimiter, submitFeedback);

export const validationRouter = express.Router();
validationRouter.get('/metrics', generalLimiter, getValidationMetrics);
validationRouter.post('/record', generalLimiter, recordValidationMetric);

export default feedbackRouter;
