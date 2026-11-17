import type { UserRole } from '@barber/shared';

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate` / `optionalAuth`. */
      user?: { id: string; role: UserRole };
      /** Parsed query and params from `validate` (Express 5 `req.query` is read-only). */
      validated?: { query?: unknown; params?: unknown };
    }
  }
}

export {};
