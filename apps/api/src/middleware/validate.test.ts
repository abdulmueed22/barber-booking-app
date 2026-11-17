import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from './errorHandler';
import { validate } from './validate';

function testApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      body: z.object({ name: z.string().trim().min(1) }).strict(),
      params: z.object({ id: z.coerce.number().int() }),
      query: z.object({ page: z.coerce.number().int().default(1) }),
    }),
    (req, res) => {
      res.json({ body: req.body as unknown, validated: req.validated });
    },
  );
  app.use(errorHandler);
  return app;
}

describe('validate', () => {
  it('replaces the body and stores parsed params and query', async () => {
    const res = await request(testApp()).post('/items/7?page=3').send({ name: '  Fade  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      body: { name: 'Fade' },
      validated: { params: { id: 7 }, query: { page: 3 } },
    });
  });

  it('returns 400 VALIDATION_ERROR for a bad body', async () => {
    const res = await request(testApp()).post('/items/7').send({ name: '', extra: 1 });

    expect(res.status).toBe(400);
    expect((res.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
  });

  it('treats a missing body as an empty object', async () => {
    const res = await request(testApp()).post('/items/7');

    expect(res.status).toBe(400);
  });
});
