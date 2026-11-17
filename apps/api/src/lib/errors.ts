import type { ErrorCode } from '@barber/shared';

/** Throw from services; the central error handler turns it into the API error shape. */
export class AppError extends Error {
  override name = 'AppError';

  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (message = 'Not found') => new AppError(404, 'NOT_FOUND', message);
