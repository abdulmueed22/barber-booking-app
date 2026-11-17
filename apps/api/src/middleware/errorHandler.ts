import type { ApiErrorBody, ErrorCode } from '@barber/shared';
import type { ErrorRequestHandler } from 'express';
import { z, ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

type Mapped = { status: number; code: ErrorCode; message: string; details?: unknown };

function field(err: unknown, key: string): unknown {
  return typeof err === 'object' && err !== null && key in err
    ? (err as Record<string, unknown>)[key]
    : undefined;
}

/** Maps any thrown value to a status and API error code (ARCHITECTURE §5). */
export function mapError(err: unknown): Mapped {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request',
      details: z.flattenError(err),
    };
  }
  const type = field(err, 'type');
  if (type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  }
  if (type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }
  const pgCode = field(err, 'code');
  if (pgCode === '23P01') {
    return { status: 409, code: 'SLOT_TAKEN', message: 'This time slot was just taken' };
  }
  if (pgCode === '23505') {
    const constraint = field(err, 'constraint');
    return {
      status: 409,
      code: 'CONFLICT',
      message: 'This record already exists',
      details: typeof constraint === 'string' ? { constraint } : undefined,
    };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' };
}

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const mapped = mapError(err);
  const log = req.log ?? logger;
  if (mapped.status >= 500) {
    log.error({ err, requestId: req.id }, 'Unhandled error');
  } else {
    log.warn({ code: mapped.code, status: mapped.status, requestId: req.id }, mapped.message);
  }

  const body: ApiErrorBody = { error: { code: mapped.code, message: mapped.message } };
  if (mapped.details !== undefined) body.error.details = mapped.details;
  res.status(mapped.status).json(body);
};
