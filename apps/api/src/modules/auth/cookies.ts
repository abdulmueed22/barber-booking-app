import type { CookieOptions, Response } from 'express';
import { env } from '../../config/env';
import { ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_MS } from '../../lib/tokens';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

/** path=/ because the web app's proxy.ts reads both cookies on page routes (ARCHITECTURE §6). */
function baseOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: env.NODE_ENV === 'production',
  };
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...baseOptions(),
    maxAge: ACCESS_TOKEN_TTL_SEC * 1000,
  });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...baseOptions(),
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

/** Same name, path and flags as when set, so browsers really delete them. */
export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, baseOptions());
  res.clearCookie(REFRESH_COOKIE, baseOptions());
}
