import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthTokenPayload, UserRole } from '../types/tracking.types';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
      rawBody?: Buffer;
    }
  }
}

export function signTrackingToken(
  payload: Omit<AuthTokenPayload, 'iat' | 'exp'>,
  expiresIn: string = env.JWT_EXPIRES_IN
): string {
  const options: SignOptions = { expiresIn: expiresIn as SignOptions['expiresIn'] };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyTrackingToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
  if (!decoded || typeof decoded.sub !== 'string' || !decoded.role) {
    throw new AppError(401, 'INVALID_TOKEN', 'JWT payload missing required claims (sub, role)');
  }
  return decoded;
}

export function extractBearerToken(headerValue?: string): string | null {
  if (!headerValue) return null;
  const parts = headerValue.trim().split(/\s+/);
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1];
  }
  return null;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing Authorization Bearer token');
    }
    req.user = verifyTrackingToken(token);
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token'));
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Role ${req.user.role} is not permitted for this action. Allowed: ${allowedRoles.join(', ')}`
        )
      );
      return;
    }
    next();
  };
}

/**
 * Authenticates incoming webhooks from the main Zenvego backend via any of:
 *   1. `x-zenvego-signature`: HMAC-SHA256 hex digest of raw request body using WEBHOOK_SECRET
 *   2. `x-webhook-secret`: constant-time comparison against WEBHOOK_SECRET
 *   3. Valid JWT Bearer token with role SYSTEM or ADMIN
 */
export function verifyWebhookAuth(req: Request, _res: Response, next: NextFunction): void {
  const signatureHeader = req.headers['x-zenvego-signature'];
  const secretHeader = req.headers['x-webhook-secret'];
  const bearerToken = extractBearerToken(req.headers.authorization);

  if (typeof signatureHeader === 'string' && req.rawBody) {
    const expected = crypto
      .createHmac('sha256', env.WEBHOOK_SECRET)
      .update(req.rawBody)
      .digest('hex');
    const provided = signatureHeader.replace(/^sha256=/, '').trim();
    if (safeCompare(expected, provided)) {
      req.user = { sub: 'zenvego-webhook-hmac', role: 'SYSTEM' };
      next();
      return;
    }
    next(new AppError(401, 'INVALID_SIGNATURE', 'Webhook HMAC signature verification failed'));
    return;
  }

  if (typeof secretHeader === 'string' && safeCompare(env.WEBHOOK_SECRET, secretHeader.trim())) {
    req.user = { sub: 'zenvego-webhook-secret', role: 'SYSTEM' };
    next();
    return;
  }

  if (bearerToken) {
    try {
      const user = verifyTrackingToken(bearerToken);
      if (user.role === 'SYSTEM' || user.role === 'ADMIN') {
        req.user = user;
        next();
        return;
      }
      // In non-production allow PARTNER to trigger lifecycle buttons from the simulator UI
      if (!env.isProd && user.role === 'PARTNER') {
        req.user = user;
        next();
        return;
      }
      next(new AppError(403, 'FORBIDDEN', 'Only SYSTEM or ADMIN tokens may invoke order webhooks'));
      return;
    } catch {
      next(new AppError(401, 'INVALID_TOKEN', 'Invalid Bearer token for webhook'));
      return;
    }
  }

  next(
    new AppError(
      401,
      'WEBHOOK_UNAUTHORIZED',
      'Provide x-zenvego-signature, x-webhook-secret, or a valid SYSTEM/ADMIN Bearer JWT'
    )
  );
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
