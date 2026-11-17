import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';

describe('GET /api/v1/health', () => {
  it('GET /api/v1/health returns 200 ok when the db ping succeeds', async () => {
    const pingDb = vi.fn().mockResolvedValue(undefined);
    const res = await request(createApp({ pingDb })).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
    expect(pingDb).toHaveBeenCalledOnce();
  });

  it('GET /api/v1/health returns 503 with db error when the db ping rejects', async () => {
    const pingDb = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const res = await request(createApp({ pingDb })).get('/api/v1/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', db: 'error' });
  });

  it('GET /api/v1/health sets Cache-Control no-store', async () => {
    const res = await request(createApp({ pingDb: () => Promise.resolve() })).get('/api/v1/health');

    expect(res.headers['cache-control']).toBe('no-store');
  });
});
