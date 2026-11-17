import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from '../lib/errors';

type Options = { windowMs: number; limit: number; message?: string };

/**
 * In-memory, per-IP rate limiter (NFR-03). Create one per app so tests stay isolated.
 * Every request counts. Over the limit → 429 RATE_LIMITED in the standard error shape,
 * with RateLimit and Retry-After headers.
 */
export function createRateLimiter({
  windowMs,
  limit,
  message = 'Too many attempts. Try again in a minute.',
}: Options): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', message));
    },
  });
}
