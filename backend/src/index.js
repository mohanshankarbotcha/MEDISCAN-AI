/**
 * index.js — Midiscanai Backend Entry Point
 * Pure Node.js + Express. Serverless-compatible for Vercel Express runtime.
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import uploadRoutes from './routes/upload.routes.js';
import analyzeRoutes from './routes/analyze.routes.js';
import authRoutes from './routes/auth.routes.js';
import chatRoutes from './routes/chat.routes.js';
import voiceRoutes from './routes/voice.routes.js';
import shareRoutes from './routes/share.routes.js';
import { feedbackRouter, validationRouter } from './routes/feedback.routes.js';
import { validateApiKey } from './services/gemini.service.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.disable('x-powered-by');

// Ensure writable temporary upload directory exists under os.tmpdir() (/tmp in serverless)
const TMP_UPLOAD_DIR = path.join(os.tmpdir(), 'mediscan-uploads');
try {
  fs.mkdirSync(TMP_UPLOAD_DIR, { recursive: true });
} catch (err) {
  console.warn('[Startup] Could not pre-create tmp upload dir:', err.message);
}

// Security headers (R4.1)
app.use(helmet({
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
  },
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'no-referrer' },
  noSniff: true,
  xXssProtection: true,
}));
app.use((req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

// CORS — supports same-origin Vercel rewrites and local/cross-origin requests
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));

// Root route for direct deployment verification
app.get('/', (req, res) => {
  res.send('✅ Midiscanai API is online and running on Node.js');
});

// Request logging
app.use(morgan('combined'));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// All API routes mounted under /api/*
app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/analyze', analyzeRoutes);
app.use('/api/results', analyzeRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/share', shareRoutes);
app.use('/api/feedback', feedbackRouter);
app.use('/api/validation', validationRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Midiscanai API',
    runtime: 'Node.js',
    version: process.version,
    serverless: Boolean(process.env.VERCEL),
    uptime: process.uptime()
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File exceeds the maximum allowed size of 40 MB.',
      code: 'FILE_TOO_LARGE',
    });
  }
  console.error('[Server Error]', err.stack);
  res.status(err.statusCode || 500).json({
    error: err.message || 'Internal server error',
    code: err.code || 'INTERNAL_ERROR'
  });
});

const __filename = fileURLToPath(import.meta.url);
const isDirectRun =
  !process.env.VERCEL &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  console.log('');
  console.log('╔════════════════════════════════════════╗');
  console.log('║     MIDISCANAI AI PROVIDER CHECK       ║');
  console.log('╠════════════════════════════════════════╣');
  console.log('║  Provider : Google Gemini API          ║');
  console.log(`║  Model    : ${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}              ║`);
  const keyValid = validateApiKey();
  console.log(`║  API Key  : ${keyValid ? '✓ Configured' : '✗ MISSING — Add to .env'}    ║`);
  console.log('╚════════════════════════════════════════╝');
  console.log('');

  app.listen(PORT, () => {
    console.log(`✅ Midiscanai API running on port ${PORT}`);
    console.log(`✅ Runtime: Node.js ${process.version}`);
    console.log(`✅ Upload tmp dir: ${TMP_UPLOAD_DIR}`);
  });
}

export default app;
