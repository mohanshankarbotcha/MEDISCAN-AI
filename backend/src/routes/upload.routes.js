/**
 * Upload Routes for Midiscanai
 */

import express from 'express';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import * as uploadController from '../controllers/upload.controller.js';
import {
  MAX_UPLOAD_BYTES,
  ALLOWED_EXTENSIONS,
  strictMulterFileFilter,
  validateUploadedFileMiddleware,
  handleUploadError,
} from '../middleware/upload.middleware.js';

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
    const rawExt = path.extname(path.basename(file.originalname || '')).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : '.bin';
    cb(null, `${uuidv4()}${safeExt}`);
  }
});

const upload = multer({
  storage,
  fileFilter: strictMulterFileFilter,
  limits: { fileSize: MAX_UPLOAD_BYTES } // 40MB
});

router.post('/', upload.single('file'), handleUploadError, validateUploadedFileMiddleware, uploadController.uploadFile);
router.delete('/:fileId', uploadController.deleteFile);

export default router;
