import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAuthCookies, setAuthCookies } from './cookies';

const mockEnv = vi.hoisted(() => ({ nodeEnv: 'test' }));

vi.mock('../../config/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../config/env')>();
  // `env` is frozen, so copy it and read NODE_ENV through a getter.
  const env = {
    ...actual.env,
    get NODE_ENV() {
      return mockEnv.nodeEnv;
    },
  };
  return { ...actual, env };
});

function testApp() {
  const app = express();
  app.get('/set', (_req, res) => {
    setAuthCookies(res, { accessToken: 'acc', refreshToken: 'ref' });
    res.sendStatus(204);
  });
  app.get('/clear', (_req, res) => {
    clearAuthCookies(res);
    res.sendStatus(204);
  });
  return app;
}

function cookies(res: { headers: Record<string, unknown> }): string[] {
  return (res.headers['set-cookie'] as string[] | undefined) ?? [];
}

const find = (list: string[], name: string) => list.find((c) => c.startsWith(`${name}=`)) ?? '';

describe('auth cookies', () => {
  afterEach(() => {
    mockEnv.nodeEnv = 'test';
  });

  it('setAuthCookies sets httpOnly, SameSite=Lax, Path=/ and the right Max-Age', async () => {
    const list = cookies(await request(testApp()).get('/set'));
    const access = find(list, 'access_token');
    const refresh = find(list, 'refresh_token');

    expect(access).toMatch(/^access_token=acc;/);
    expect(access).toContain('Max-Age=900');
    expect(refresh).toMatch(/^refresh_token=ref;/);
    expect(refresh).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
    for (const cookie of [access, refresh]) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');
      expect(cookie).not.toContain('Secure');
    }
  });

  it('secure flag only in production', async () => {
    mockEnv.nodeEnv = 'production';
    const list = cookies(await request(testApp()).get('/set'));

    expect(find(list, 'access_token')).toContain('Secure');
    expect(find(list, 'refresh_token')).toContain('Secure');
  });

  it('clearAuthCookies expires both cookies', async () => {
    const list = cookies(await request(testApp()).get('/clear'));

    for (const name of ['access_token', 'refresh_token']) {
      const cookie = find(list, name);
      expect(cookie).toMatch(new RegExp(`^${name}=;`));
      expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain('HttpOnly');
    }
  });
});
