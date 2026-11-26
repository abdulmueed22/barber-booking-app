import { ipKeyGenerator, rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from '../lib/errors';

type Options = {
  windowMs: number;
  limit: number;
  message?: string;
  /** Count per logged-in user instead of per IP. Must run after `authenticate`. */
  byUser?: boolean;
  /** Count per user when logged in, else per IP (routes behind `optionalAuth`, e.g. the chatbot). */
  byUserOrIp?: boolean;
};

/**
 * In-memory, per-IP rate limiter (NFR-03). Create one per app so tests stay isolated.
 * Every request counts. Over the limit → 429 RATE_LIMITED in the standard error shape,
 * with RateLimit and Retry-After headers.
 */
export function createRateLimiter({
  windowMs,
  limit,
  message = 'Too many attempts. Try again in a minute.',
  byUser = false,
  byUserOrIp = false,
}: Options): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(byUser ? { keyGenerator: (req) => `user:${req.user?.id ?? 'anonymous'}` } : {}),
    ...(byUserOrIp
      ? {
          keyGenerator: (req) =>
            req.user ? `user:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`,
        }
      : {}),
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', message));
    },
  });
}
