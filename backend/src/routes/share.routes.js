/**
 * share.routes.js — 24-Hour Expiring Doctor Share Links + View Logging (R3.4)
 * Persisted to os.tmpdir()/mediscan-shares.json for Windows & Vercel /tmp safety.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { verifyAccessToken } from '../utils/jwt.js';

const router = express.Router();

export const SHARE_TTL_MS = 24 * 60 * 60 * 1000; // Exact 24 hours
const MAX_SNAPSHOT_BYTES = 512 * 1024; // 512 KB cap for anonymized report snapshot
const MAX_VIEWS_PER_SHARE = 500;
const STORE_PATH = path.join(os.tmpdir(), 'mediscan-shares.json');

const PII_KEYS = new Set([
  'email',
  'phone',
  'phonenumber',
  'mobile',
  'mobilenumber',
  'ssn',
  'aadhaar',
  'aadhar',
  'passport',
  'address',
  'street',
  'dob',
  'dateofbirth',
  'password',
  'passwordhash',
  'refreshtoken',
  'accesstoken',
  'patientname',
  'fullname',
  'mrn',
  'ip',
  'ipaddress',
]);

/** @type {Map<string, { token: string, ownerUserId: string | null, createdAt: number, expiresAt: number, reportSnapshot: object, views: Array<{ viewedAt: string, userAgent: string, ipHash: string }> }>} */
const shareStore = new Map();

function loadStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === 'object' ? Object.entries(parsed) : []);
    const now = Date.now();
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2) continue;
      const [token, record] = entry;
      if (!token || !record || typeof record !== 'object') continue;
      if (typeof record.expiresAt !== 'number' || now >= record.expiresAt) continue;
      shareStore.set(token, {
        token,
        ownerUserId: record.ownerUserId ?? null,
        createdAt: Number(record.createdAt) || now,
        expiresAt: record.expiresAt,
        reportSnapshot: record.reportSnapshot ?? {},
        views: Array.isArray(record.views) ? record.views : [],
      });
    }
  } catch (err) {
    console.warn('[ShareStore] Could not load persisted shares:', err.message);
  }
}

function persistStore() {
  try {
    const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const serialized = JSON.stringify(Array.from(shareStore.entries()));
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('[ShareStore] Could not persist shares atomically:', err.message);
  }
}

function stripPii(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripPii(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (PII_KEYS.has(normalized)) continue;
      clean[key] = stripPii(val, depth + 1);
    }
    return clean;
  }
  return value;
}

function hashClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  return crypto.createHash('sha256').update(String(rawIp)).digest('hex').slice(0, 12);
}

function getOptionalUserId(req) {
  if (req.user?.id) return String(req.user.id);
  if (req.user?.sub) return String(req.user.sub);
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = verifyAccessToken(authHeader.slice(7).trim());
      const id = decoded.sub ?? decoded.id ?? decoded.userId;
      return id ? String(id) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function buildShareUrl(req, token) {
  const envOrigin = process.env.FRONTEND_URL?.trim();
  const reqOrigin = req.get('origin')?.trim();
  const host = req.get('host');
  const fallbackOrigin = host ? `${req.protocol}://${host}` : 'http://localhost:3000';
  const baseUrl = (envOrigin || reqOrigin || fallbackOrigin).replace(/\/+$/, '');
  return `${baseUrl}/share/${token}`;
}

function getValidRecord(token) {
  const record = shareStore.get(token);
  if (!record) return null;
  if (Date.now() >= record.expiresAt) {
    shareStore.delete(token);
    persistStore();
    return null;
  }
  return record;
}

/**
 * Deletes all share links owned by a specific userId (called on account deletion).
 */
export function clearSharesForUser(userId) {
  if (userId === undefined || userId === null || userId === '') return 0;
  const target = String(userId);
  let removed = 0;

  for (const [token, record] of shareStore.entries()) {
    if (record.ownerUserId !== null && String(record.ownerUserId) === target) {
      shareStore.delete(token);
      removed += 1;
    }
  }

  if (removed > 0) {
    persistStore();
  }
  return removed;
}

// Load persisted shares on module boot
loadStore();

/**
 * POST /api/share
 * Creates a 24-hour expiring anonymized doctor share link.
 */
router.post('/', (req, res) => {
  const rawPayload = req.body && typeof req.body === 'object'
    ? (req.body.reportSnapshot !== undefined ? req.body.reportSnapshot : req.body)
    : null;

  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload) || Object.keys(rawPayload).length === 0) {
    return res.status(400).json({
      error: 'A non-empty anonymized reportSnapshot object is required.',
      code: 'INVALID_SHARE_PAYLOAD',
    });
  }

  const sanitizedSnapshot = stripPii(rawPayload);
  const serializedSize = Buffer.byteLength(JSON.stringify(sanitizedSnapshot), 'utf8');
  if (serializedSize > MAX_SNAPSHOT_BYTES) {
    return res.status(413).json({
      error: 'Share snapshot payload exceeds the 512 KB limit.',
      code: 'SHARE_PAYLOAD_TOO_LARGE',
    });
  }

  const token = crypto.randomBytes(24).toString('base64url');
  const createdAt = Date.now();
  const expiresAt = createdAt + SHARE_TTL_MS;
  const ownerUserId = getOptionalUserId(req);

  const record = {
    token,
    ownerUserId,
    createdAt,
    expiresAt,
    reportSnapshot: sanitizedSnapshot,
    views: [],
  };

  shareStore.set(token, record);
  persistStore();

  return res.status(201).json({
    token,
    shareUrl: buildShareUrl(req, token),
    expiresAt,
    viewCount: 0,
  });
});

/**
 * GET /api/share/:token
 * Returns the anonymized snapshot and appends a privacy-preserving view log entry.
 */
router.get('/:token', (req, res) => {
  const { token } = req.params;
  const record = getValidRecord(token);

  if (!record) {
    return res.status(410).json({
      error: 'This doctor share link has expired (24h limit).',
      code: 'SHARE_LINK_EXPIRED',
    });
  }

  const viewEntry = {
    viewedAt: new Date().toISOString(),
    userAgent: String(req.get('user-agent') || 'unknown').slice(0, 160),
    ipHash: hashClientIp(req),
  };

  record.views.push(viewEntry);
  if (record.views.length > MAX_VIEWS_PER_SHARE) {
    record.views = record.views.slice(-MAX_VIEWS_PER_SHARE);
  }
  persistStore();

  return res.status(200).json({
    token: record.token,
    reportSnapshot: record.reportSnapshot,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    viewCount: record.views.length,
    views: record.views,
  });
});

/**
 * GET /api/share/:token/logs
 * Returns view logs without incrementing viewCount.
 */
router.get('/:token/logs', (req, res) => {
  const { token } = req.params;
  const record = getValidRecord(token);

  if (!record) {
    return res.status(410).json({
      error: 'This doctor share link has expired (24h limit).',
      code: 'SHARE_LINK_EXPIRED',
    });
  }

  return res.status(200).json({
    token: record.token,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    viewCount: record.views.length,
    views: record.views,
  });
});

/**
 * DELETE /api/share/:token
 * Immediately revokes an active share link.
 */
router.delete('/:token', (req, res) => {
  const { token } = req.params;
  if (!shareStore.has(token)) {
    return res.status(404).json({
      error: 'Share link not found.',
      code: 'SHARE_LINK_NOT_FOUND',
    });
  }

  shareStore.delete(token);
  persistStore();

  return res.status(200).json({
    revoked: true,
    token,
  });
});

export default router;
