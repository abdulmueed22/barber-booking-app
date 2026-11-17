import type { UserRole } from '@barber/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { unauthorized, verifyAccessToken } from '../lib/tokens';

const ACCESS_COOKIE = 'access_token';

function readAccessCookie(cookies: unknown): string | undefined {
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[ACCESS_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * Verifies the access cookie and sets `req.user`. 401 UNAUTHORIZED if it is missing or invalid.
 * No DB lookup: the JWT lives 15 minutes and /auth/refresh re-checks the user (ARCHITECTURE §6).
 */
export const authenticate: RequestHandler = (req, _res, next) => {
  try {
    const token = readAccessCookie(req.cookies);
    if (!token) throw unauthorized();
    req.user = verifyAccessToken(token);
    next();
  } catch (error) {
    next(error);
  }
};

/** Like `authenticate`, but a missing or invalid token just leaves `req.user` undefined. Never fails. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = readAccessCookie(req.cookies);
  if (token) {
    try {
      req.user = verifyAccessToken(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
};

/** Must run after `authenticate`. 401 without a user, 403 FORBIDDEN when the role is not allowed. */
export function authorize(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have access to this resource'));
      return;
    }
    next();
  };
}
