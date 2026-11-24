import type { ApiErrorBody } from '@barber/shared';
import type request from 'supertest';

/** The error code of an API error response. */
export const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

/** The error details of an API error response. */
export const detailsOf = (res: request.Response) => (res.body as ApiErrorBody).error.details;
