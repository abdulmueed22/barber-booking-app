// @vitest-environment node
import type { UserRole } from '@barber/shared';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { decide, handleAuth } from './proxy-auth';

const SECRET = 'proxy-test-secret-at-least-32-characters';
const API_URL = 'http://api.test';

async function accessToken(role: UserRole, opts: { secret?: string; exp?: string } = {}) {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('user-1')
    .setIssuer('barber-api')
    .setAudience('barber-web')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '15m')
    .sign(new TextEncoder().encode(opts.secret ?? SECRET));
}

function request(path: string, cookies: Record<string, string> = {}) {
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

const noFetch = vi.fn(() => Promise.reject(new Error('fetch should not be called')));

function run(req: NextRequest, fetchImpl: typeof fetch = noFetch) {
  return handleAuth(req, { secret: SECRET, apiUrl: API_URL, fetch: fetchImpl });
}

const location = (res: Response) => res.headers.get('location');
const passes = (res: Response) => res.headers.get('x-middleware-next') === '1';

describe('decide', () => {
  it('maps roles and paths to decisions', () => {
    expect(decide('/admin', 'admin')).toBe('allow');
    expect(decide('/admin', 'customer')).toBe('forbidden');
    expect(decide('/account', null)).toBe('login');
    expect(decide('/login', 'barber')).toBe('home');
    expect(decide('/login', null)).toBe('allow');
    expect(decide('/shops', null)).toBe('allow');
  });
});

describe('handleAuth', () => {
  it('customer visiting /admin is redirected to /403', async () => {
    const res = await run(request('/admin', { access_token: await accessToken('customer') }));

    expect(location(res)).toBe('http://localhost:3000/403');
  });

  it('barber visiting /account is redirected to /403', async () => {
    const res = await run(request('/account', { access_token: await accessToken('barber') }));

    expect(location(res)).toBe('http://localhost:3000/403');
  });

  it('admin visiting /barber is redirected to /403', async () => {
    const res = await run(request('/barber', { access_token: await accessToken('admin') }));

    expect(location(res)).toBe('http://localhost:3000/403');
  });

  it('logged-out user visiting /barber/shop is redirected to /login?next=%2Fbarber%2Fshop', async () => {
    const res = await run(request('/barber/shop'));

    expect(location(res)).toBe('http://localhost:3000/login?next=%2Fbarber%2Fshop');
  });

  it('next keeps the query string', async () => {
    const res = await run(request('/book/abc?service=1'));

    expect(location(res)).toBe(
      `http://localhost:3000/login?next=${encodeURIComponent('/book/abc?service=1')}`,
    );
  });

  it('barber visiting /barber passes', async () => {
    const res = await run(request('/barber', { access_token: await accessToken('barber') }));

    expect(passes(res)).toBe(true);
    expect(location(res)).toBeNull();
  });

  it('logged-in customer visiting /login is redirected to /', async () => {
    const res = await run(request('/login', { access_token: await accessToken('customer') }));

    expect(location(res)).toBe('http://localhost:3000/');
  });

  it('logged-in customer on /register?next=/book/x is sent to next, not home', async () => {
    const res = await run(
      request('/register?next=%2Fbook%2Ffade-studio', {
        access_token: await accessToken('customer'),
      }),
    );

    expect(location(res)).toBe('http://localhost:3000/book/fade-studio');
  });

  it('logged-in barber on /login?next=/account is sent home (role cannot open next)', async () => {
    const res = await run(
      request('/login?next=%2Faccount%2Fbookings', { access_token: await accessToken('barber') }),
    );

    expect(location(res)).toBe('http://localhost:3000/barber');
  });

  it('unsafe next on /login falls back to home', async () => {
    const res = await run(
      request('/login?next=%2F%2Fevil.com', { access_token: await accessToken('customer') }),
    );

    expect(location(res)).toBe('http://localhost:3000/');
  });

  it('guest visiting /register sees the page', async () => {
    const res = await run(request('/register'));

    expect(passes(res)).toBe(true);
  });

  it('expired access with valid refresh passes and forwards Set-Cookie', async () => {
    const fresh = await accessToken('barber');
    const fetchMock = vi.fn((_url: string | URL | Request, _init?: RequestInit) => {
      const headers = new Headers();
      headers.append('set-cookie', `access_token=${fresh}; Max-Age=900; Path=/; HttpOnly`);
      headers.append('set-cookie', 'refresh_token=new-refresh; Max-Age=604800; Path=/; HttpOnly');
      return Promise.resolve(new Response('{}', { status: 200, headers }));
    });
    const res = await run(
      request('/barber', {
        access_token: await accessToken('barber', { exp: '-1m' }),
        refresh_token: 'old-refresh',
      }),
      fetchMock,
    );

    expect(passes(res)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/auth/refresh');
    expect(new Headers(init?.headers).get('cookie')).toBe('refresh_token=old-refresh');
    const forwarded = res.headers.getSetCookie();
    expect(forwarded.some((c) => c.startsWith('access_token='))).toBe(true);
    expect(forwarded.some((c) => c.startsWith('refresh_token=new-refresh'))).toBe(true);
    // Server components in the same request see the new cookie.
    expect(res.headers.get('x-middleware-request-cookie')).toContain(`access_token=${fresh}`);
  });

  it('refreshed session with the wrong role still goes to /403', async () => {
    const fresh = await accessToken('customer');
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response('{}', {
          status: 200,
          headers: { 'set-cookie': `access_token=${fresh}; Path=/; HttpOnly` },
        }),
      ),
    );
    const res = await run(request('/admin', { refresh_token: 'r' }), fetchMock);

    expect(location(res)).toBe('http://localhost:3000/403');
    expect(res.headers.getSetCookie().some((c) => c.startsWith('access_token='))).toBe(true);
  });

  it('expired access with failed refresh redirects to login and deletes cookies', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 401 })));
    const res = await run(
      request('/account', {
        access_token: await accessToken('customer', { exp: '-1m' }),
        refresh_token: 'revoked',
      }),
      fetchMock,
    );

    expect(location(res)).toBe('http://localhost:3000/login?next=%2Faccount');
    const cleared = res.headers.getSetCookie();
    expect(cleared.some((c) => c.startsWith('access_token=;'))).toBe(true);
    expect(cleared.some((c) => c.startsWith('refresh_token=;'))).toBe(true);
  });

  it('API down during refresh counts as logged out but still shows /login', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    const res = await run(request('/login', { refresh_token: 'r' }), fetchMock);

    expect(passes(res)).toBe(true);
  });

  it('token signed with another secret counts as logged out', async () => {
    const forged = await accessToken('admin', { secret: 'another-secret-that-is-32-chars-long!!' });
    const res = await run(request('/admin', { access_token: forged }));

    expect(location(res)).toBe('http://localhost:3000/login?next=%2Fadmin');
  });
});
