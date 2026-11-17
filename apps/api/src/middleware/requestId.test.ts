import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';

const app = () => createApp({ pingDb: () => Promise.resolve() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('requestId middleware', () => {
  it('generates an x-request-id when none is sent', async () => {
    const res = await request(app()).get('/api/v1/health');

    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  it('echoes a valid incoming x-request-id', async () => {
    const res = await request(app()).get('/api/v1/health').set('x-request-id', 'abc-123_XYZ');

    expect(res.headers['x-request-id']).toBe('abc-123_XYZ');
  });

  it('replaces an invalid incoming x-request-id', async () => {
    const tooLong = 'a'.repeat(129);
    const res1 = await request(app()).get('/api/v1/health').set('x-request-id', tooLong);
    const res2 = await request(app()).get('/api/v1/health').set('x-request-id', 'bad id<script>');

    expect(res1.headers['x-request-id']).toMatch(UUID);
    expect(res2.headers['x-request-id']).toMatch(UUID);
  });
});
