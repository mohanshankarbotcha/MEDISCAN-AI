/**
 * Analysis Routes for Midiscanai
 */

import express from 'express';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import * as analyzeController from '../controllers/analyze.controller.js';
import { analysisLimiter, generalLimiter } from '../middleware/rateLimiter.middleware.js';
import { validateFileId } from '../middleware/security.middleware.js';
import { createAuditLogger } from '../middleware/audit.middleware.js';

const router = express.Router();

const getUploadDir = () => {
  const dir = path.join(os.tmpdir(), 'mediscan-uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, getUploadDir());
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.txt';
    cb(null, `${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf', 'text/plain'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error('Only PNG, JPG, WEBP, PDF, and TXT files are accepted');
      err.statusCode = 415;
      err.code = 'UNSUPPORTED_TYPE';
      cb(err, false);
    }
  },
  limits: { fileSize: 40 * 1024 * 1024 }
});

const optionalUpload = (req, res, next) => {
  if (req.is('multipart/form-data')) {
    return upload.single('file')(req, res, next);
  }
  return next();
};

const validateAnalyzeInput = (req, res, next) => {
  if (req.file || (typeof req.body?.text === 'string' && req.body.text.trim().length > 0)) {
    return next();
  }
  return validateFileId(req, res, next);
};

router.get('/samples', analyzeController.getSamples);
router.post('/translate', generalLimiter, analyzeController.translateAnalysis);
router.post('/', analysisLimiter, optionalUpload, validateAnalyzeInput, createAuditLogger, analyzeController.analyzeReport);
router.get('/:fileId', validateFileId, analyzeController.getResults);

export default router;
