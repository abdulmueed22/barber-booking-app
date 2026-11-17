import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { env } from './config/env';

const app = () => createApp({ pingDb: () => Promise.resolve() });

describe('createApp', () => {
  it('sets helmet security headers and hides x-powered-by', async () => {
    const res = await request(app()).get('/api/v1/health');

    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows CORS with credentials for CORS_ORIGIN only', async () => {
    const allowed = await request(app()).get('/api/v1/health').set('Origin', env.CORS_ORIGIN);
    expect(allowed.headers['access-control-allow-origin']).toBe(env.CORS_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const other = await request(app()).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});
