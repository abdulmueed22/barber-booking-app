import type { RequestHandler } from 'express';
import type { z } from 'zod';

type Schemas = { body?: z.ZodType; query?: z.ZodType; params?: z.ZodType };

/**
 * Parses the request with Zod. The parsed body replaces `req.body`; parsed query and params
 * go to `req.validated`. A ZodError reaches the error handler as 400 VALIDATION_ERROR.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
      if (schemas.query || schemas.params) {
        req.validated = {
          query: schemas.query ? schemas.query.parse(req.query) : undefined,
          params: schemas.params ? schemas.params.parse(req.params) : undefined,
        };
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
