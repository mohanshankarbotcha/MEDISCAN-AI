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
    const ext = path.extname(file.originalname) || '.bin';
    cb(null, `${uuidv4()}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf', 'text/plain'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only PNG, JPG, WEBP, PDF, and TXT files are accepted');
    err.statusCode = 415;
    err.code = 'UNSUPPORTED_TYPE';
    cb(err, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 40 * 1024 * 1024 } // 40MB
});

router.post('/', upload.single('file'), uploadController.uploadFile);
router.delete('/:fileId', uploadController.deleteFile);

export default router;
