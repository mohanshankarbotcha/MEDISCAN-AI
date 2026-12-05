/**
 * Token Service for Midiscanai using jsonwebtoken
 */

import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { AppError } from '../utils/errorHandler.js';

export class TokenService {
  /**
   * Generates a JWT access token
   */
  static generateAccessToken(userId, email, role) {
    const payload = {
      sub: userId.toString(),
      email,
      role,
      type: 'access'
    };
    
    const secret = process.env.JWT_SECRET || process.env.SECRET_KEY;
    return jwt.sign(payload, secret, {
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
      algorithm: 'HS256'
    });
  }

  /**
   * Generates a JWT refresh token
   */
  static generateRefreshToken(userId) {
    const payload = {
      sub: userId.toString(),
      type: 'refresh'
    };
    
    const secret = process.env.JWT_SECRET || process.env.SECRET_KEY;
    return jwt.sign(payload, secret, {
      expiresIn: '7d'
    });
  }

  /**
   * Verifies a JWT token
   */
  static verifyToken(token) {
    try {
      const secret = process.env.JWT_SECRET || process.env.SECRET_KEY;
      return jwt.verify(token, secret);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError('Token has expired — please log in again', 401);
      }
      throw new AppError('Invalid token — please log in again', 401);
    }
  }

  /**
   * Generates a secure random 64-character hex string
   */
  static generateSecureToken() {
    return crypto.randomBytes(32).toString('hex');
  }
}
