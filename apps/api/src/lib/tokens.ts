import { createHmac, randomBytes } from 'node:crypto';
import { userRoleSchema, type UserRole } from '@barber/shared';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './errors';

/** Must match apps/web/src/lib/proxy-auth.ts, which verifies the same token with jose. */
export const ACCESS_TOKEN_ISSUER = 'barber-api';
export const ACCESS_TOKEN_AUDIENCE = 'barber-web';
export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AccessClaims = { id: string; role: UserRole };

export const unauthorized = (message = 'Please log in') =>
  new AppError(401, 'UNAUTHORIZED', message);

export function signAccessToken(
  user: AccessClaims,
  secret: string = env.JWT_ACCESS_SECRET,
): string {
  return jwt.sign({ role: user.role }, secret, {
    algorithm: 'HS256',
    subject: user.id,
    issuer: ACCESS_TOKEN_ISSUER,
    audience: ACCESS_TOKEN_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  });
}

/** Verifies signature, algorithm, issuer, audience and expiry. Throws 401 UNAUTHORIZED on any failure. */
export function verifyAccessToken(token: string): AccessClaims {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      clockTolerance: 5,
    });
  } catch {
    throw unauthorized();
  }
  if (typeof payload === 'string' || typeof payload.sub !== 'string') throw unauthorized();
  const role = userRoleSchema.safeParse(payload.role);
  if (!role.success) throw unauthorized();
  return { id: payload.sub, role: role.data };
}

/** Random, URL-safe opaque token (refresh and reset tokens). 64 bytes → 86 characters. */
export function generateOpaqueToken(bytes = 64): string {
  return randomBytes(bytes).toString('base64url');
}

/** HMAC-SHA256 of a token, keyed with JWT_REFRESH_SECRET. Only this hash is stored. */
export function hashToken(token: string): string {
  return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}
