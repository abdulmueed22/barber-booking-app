import type { RequestHandler } from 'express';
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
