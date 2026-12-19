/**
 * jwt.js — Strict 1-hour Access Token & Revocable Refresh Token Utilities
 * R4.3: Access tokens expire in 1h (3600s); refresh tokens support jti revocation
 * on logout and bulk revocation on account deletion.
 */

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export const ACCESS_TOKEN_TTL = '1h';
export const ACCESS_TOKEN_TTL_SECONDS = 3600;
export const REFRESH_TOKEN_TTL = '7d';

/** Revoked refresh token JTIs (in-memory Set). */
export const revokedRefreshTokens = new Set();

/** Active refresh token JTI -> userId map for bulk revocation on account deletion. */
const activeRefreshTokens = new Map();

let ephemeralSecret = null;
let missingSecretWarned = false;

function getJwtSecret() {
  const configured = process.env.SECRET_KEY || process.env.JWT_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECRET_KEY environment variable is required in production.');
  }

  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(48).toString('base64url');
  }
  if (!missingSecretWarned) {
    console.warn(
      '[JWT] SECRET_KEY is not set — using a cryptographically random ephemeral secret for this non-production process.'
    );
    missingSecretWarned = true;
  }
  return ephemeralSecret;
}

function stripReservedClaims(payload = {}) {
  const clean = { ...(payload && typeof payload === 'object' ? payload : {}) };
  delete clean.exp;
  delete clean.iat;
  delete clean.nbf;
  delete clean.jti;
  return clean;
}

function extractUserId(payload = {}) {
  const raw = payload.sub ?? payload.userId ?? payload.id;
  if (raw === undefined || raw === null || raw === '') return null;
  return String(raw);
}

/**
 * Issues a signed HS256 access token expiring in exactly 1 hour (3600 seconds).
 */
export function issueAccessToken(payload = {}) {
  const claims = {
    ...stripReservedClaims(payload),
    type: 'access',
  };

  return jwt.sign(claims, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL,
    jwtid: crypto.randomUUID(),
  });
}

/**
 * Issues a signed HS256 refresh token expiring in 7 days and tracks its jti.
 */
export function issueRefreshToken(payload = {}) {
  const jti = crypto.randomUUID();
  const claims = {
    ...stripReservedClaims(payload),
    type: 'refresh',
  };

  const token = jwt.sign(claims, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: REFRESH_TOKEN_TTL,
    jwtid: jti,
  });

  const decoded = jwt.decode(token);
  const expiresAt = decoded && typeof decoded.exp === 'number'
    ? decoded.exp * 1000
    : Date.now() + 7 * 24 * 60 * 60 * 1000;

  const userId = extractUserId(claims);
  if (userId) {
    activeRefreshTokens.set(jti, userId);
  }

  return { token, jti, expiresAt };
}

/**
 * Verifies signature, expiration, and type === 'access'.
 */
export function verifyAccessToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Access token is required.');
  }

  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  });

  if (!decoded || decoded.type !== 'access') {
    throw new Error('Invalid token type — expected access token.');
  }

  return decoded;
}

/**
 * Verifies signature, expiration, type === 'refresh', and non-revoked jti.
 */
export function verifyRefreshToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Refresh token is required.');
  }

  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  });

  if (!decoded || decoded.type !== 'refresh') {
    throw new Error('Invalid token type — expected refresh token.');
  }

  if (!decoded.jti) {
    throw new Error('Refresh token is missing jti claim.');
  }

  if (revokedRefreshTokens.has(decoded.jti)) {
    const err = new Error('Refresh token has been revoked.');
    err.code = 'TOKEN_REVOKED';
    throw err;
  }

  return decoded;
}

/**
 * Revokes a refresh token by JWT string or raw jti.
 */
export function revokeRefreshToken(tokenOrJti) {
  if (!tokenOrJti || typeof tokenOrJti !== 'string') {
    return false;
  }

  const trimmed = tokenOrJti.trim();
  if (!trimmed) return false;

  let jti = null;
  if (trimmed.includes('.')) {
    try {
      const decoded = jwt.verify(trimmed, getJwtSecret(), {
        algorithms: ['HS256'],
        ignoreExpiration: true,
      });
      if (decoded && decoded.type === 'refresh' && decoded.jti) {
        jti = decoded.jti;
      }
    } catch {
      return false;
    }
  } else {
    jti = trimmed;
  }

  if (!jti) return false;

  revokedRefreshTokens.add(jti);
  activeRefreshTokens.delete(jti);
  return true;
}

/**
 * Revokes all tracked refresh tokens belonging to a userId.
 */
export function revokeAllRefreshTokensForUser(userId) {
  if (userId === undefined || userId === null || userId === '') {
    return 0;
  }
  const target = String(userId);
  let count = 0;

  for (const [jti, ownerId] of activeRefreshTokens.entries()) {
    if (ownerId === target) {
      revokedRefreshTokens.add(jti);
      activeRefreshTokens.delete(jti);
      count += 1;
    }
  }

  return count;
}

/**
 * Checks whether a refresh token jti has been revoked.
 */
export function isRefreshTokenRevoked(jti) {
  if (!jti || typeof jti !== 'string') return false;
  return revokedRefreshTokens.has(jti);
}
