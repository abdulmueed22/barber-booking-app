import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time comparison of two strings of any length (SHA-256 digests have equal length). */
export function secretsMatch(given: string | undefined, expected: string): boolean {
  if (given === undefined) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * Guards `/jobs/*` (task 8.4): header `x-cron-secret` must equal `CRON_SECRET`. No user session is involved, so
 * a logged-in user's cookies grant nothing. No secret configured → 503 JOBS_DISABLED.
 */
export function cronSecret(secret: string | undefined): RequestHandler {
  return (req, _res, next) => {
    if (!secret) {
      next(new AppError(503, 'JOBS_DISABLED', 'Scheduled jobs are not configured'));
      return;
    }
    const header = req.get('x-cron-secret');
    if (!secretsMatch(header, secret)) {
      next(new AppError(401, 'CRON_UNAUTHORIZED', 'Missing or wrong cron secret'));
      return;
    }
    next();
  };
}
