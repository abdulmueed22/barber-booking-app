import type { RequestHandler } from 'express';

/** Private, per-user responses must never be cached by the browser or a proxy. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};
