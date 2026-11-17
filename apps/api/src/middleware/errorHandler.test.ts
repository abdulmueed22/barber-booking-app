import type { ApiErrorBody } from '@barber/shared';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../app';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { errorHandler, serializeError } from './errorHandler';
import { notFound } from './notFound';

const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

function pgError(code: string, extra: Record<string, unknown> = {}): Error {
  return Object.assign(new Error('postgres error'), { code, ...extra });
}

/** A throwaway app: each route throws a different error into the real handler. */
function testApp() {
  const app = express();
  app.use(express.json());
  app.get('/app-error', () => {
    throw new AppError(403, 'FORBIDDEN', 'Not your shop', { shopId: 's1' });
  });
  app.get('/zod', () => {
    z.object({ name: z.string() }).parse({});
  });
  app.post('/json', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/exclusion', () => {
    throw pgError('23P01');
  });
  app.get('/wrapped-exclusion', () => {
    // Drizzle wraps driver errors: DrizzleQueryError { cause: <pg error> }.
    throw Object.assign(new Error('Failed query: insert into "bookings" ...'), {
      cause: pgError('23P01', { constraint: 'no_staff_overlap' }),
    });
  });
  app.get('/unique', () => {
    throw pgError('23505', { constraint: 'users_email_key' });
  });
  app.get('/boom', () => {
    throw new Error('secret connection string postgres://admin:hunter2@db');
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps AppError to its status and code', async () => {
    const res = await request(testApp()).get('/app-error');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Not your shop', details: { shopId: 's1' } },
    });
  });

  it('maps ZodError to 400 VALIDATION_ERROR with details', async () => {
    const res = await request(testApp()).get('/zod');

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    expect((errorOf(res).details as { fieldErrors: object }).fieldErrors).toHaveProperty('name');
  });

  it('maps malformed JSON body to 400 INVALID_JSON', async () => {
    const res = await request(testApp())
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"bad"');

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('INVALID_JSON');
  });

  it('maps postgres 23P01 to 409 SLOT_TAKEN', async () => {
    const res = await request(testApp()).get('/exclusion');

    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('SLOT_TAKEN');
  });

  it('maps a Drizzle-wrapped postgres 23P01 (error.cause) to 409 SLOT_TAKEN', async () => {
    const res = await request(testApp()).get('/wrapped-exclusion');

    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('SLOT_TAKEN');
  });

  it('maps postgres 23505 to 409 CONFLICT', async () => {
    const res = await request(testApp()).get('/unique');

    expect(res.status).toBe(409);
    expect(errorOf(res)).toMatchObject({
      code: 'CONFLICT',
      details: { constraint: 'users_email_key' },
    });
  });

  it('maps unknown errors to 500 INTERNAL_ERROR without leaking the message or stack', async () => {
    const res = await request(testApp()).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(res.text).not.toContain('hunter2');
    expect(res.text).not.toContain('at ');
  });

  it('returns 404 NOT_FOUND for unknown /api/v1 routes', async () => {
    const res = await request(createApp({ pingDb: () => Promise.resolve() })).get(
      '/api/v1/does-not-exist',
    );

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
});

/** Shape of Drizzle 0.45's DrizzleQueryError: params as a property and in the message. */
function drizzleQueryError(): Error {
  const query = 'insert into "users" ("email", "password_hash") values ($1, $2)';
  const params = ['ali@example.com', '$2b$12$secret-hash'];
  return Object.assign(
    new Error(`Failed query: ${query}
params: ${params.join(',')}`),
    {
      name: 'DrizzleQueryError',
      query,
      params,
      cause: pgError('22001', { message: 'value too long for type character varying(254)' }),
    },
  );
}

describe('errorHandler logging', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('500 log never contains Drizzle params', async () => {
    const spy = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const app = express();
    app.get('/db-fail', () => {
      throw drizzleQueryError();
    });
    app.use(errorHandler);

    const res = await request(app).get('/db-fail');

    expect(res.status).toBe(500);
    expect(spy).toHaveBeenCalledOnce();
    const logged = JSON.stringify(spy.mock.calls[0]?.[0]);
    expect(logged).not.toContain('secret-hash');
    expect(logged).not.toContain('ali@example.com');
    expect(logged).toContain('insert into \\"users\\"');
    expect(logged).toContain('22001');
  });

  it('serializeError keeps only safe fields', () => {
    const out = serializeError(drizzleQueryError());

    expect(Object.keys(out).sort()).toEqual(
      ['causeMessage', 'code', 'message', 'name', 'query'].sort(),
    );
    expect(out.message).toBe(
      'Failed query: insert into "users" ("email", "password_hash") values ($1, $2)',
    );
  });
});
