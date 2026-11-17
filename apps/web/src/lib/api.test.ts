import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, navigation } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(impl: (...args: unknown[]) => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function catchError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error('expected the promise to reject');
}

describe('apiFetch', () => {
  it('sends credentials include and a relative URL in the browser', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(jsonResponse({ status: 'ok', db: 'ok' })));

    const data = await apiFetch('/api/v1/health');

    expect(data).toEqual({ status: 'ok', db: 'ok' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/health');
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('Accept')).toBe('application/json');
  });

  it('rejects paths that do not start with /api/', async () => {
    stubFetch(() => Promise.resolve(jsonResponse({})));

    await expect(apiFetch('https://evil.example/api/v1/health')).rejects.toThrow(/\/api\//);
  });

  it('throws ApiError with code and message from the error body', async () => {
    stubFetch(() =>
      Promise.resolve(
        jsonResponse(
          { error: { code: 'SLOT_TAKEN', message: 'Just taken', details: { a: 1 } } },
          409,
        ),
      ),
    );

    const error = await catchError(apiFetch('/api/v1/bookings', { method: 'POST', body: '{}' }));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'SLOT_TAKEN',
      message: 'Just taken',
      details: { a: 1 },
    });
  });

  it('throws NETWORK_ERROR when fetch rejects', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    const error = await catchError(apiFetch('/api/v1/health'));

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('throws UNKNOWN_ERROR for a non-JSON error response', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })));

    const error = await catchError(apiFetch('/api/v1/health'));

    expect(error).toMatchObject({ status: 502, code: 'UNKNOWN_ERROR' });
  });

  it('returns undefined for 204', async () => {
    stubFetch(() => Promise.resolve(new Response(null, { status: 204 })));

    await expect(apiFetch('/api/v1/things/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('sets a JSON content type when a body is sent', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(jsonResponse({ ok: true })));

    await apiFetch('/api/v1/things', { method: 'POST', body: JSON.stringify({ a: 1 }) });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });
});

const unauthorized = () =>
  jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Please log in' } }, 401);

/** Routes fetch calls by URL: refresh gets `refresh`, everything else follows `responses` in order. */
function stubRoutes(responses: Array<() => Response>, refresh: () => Response | Promise<Response>) {
  let i = 0;
  return stubFetch((...args: unknown[]) => {
    const url = String(args[0]);
    if (url === '/api/v1/auth/refresh') return Promise.resolve(refresh());
    const next = responses[Math.min(i, responses.length - 1)]!;
    i += 1;
    return Promise.resolve(next());
  });
}

describe('apiFetch refresh on 401', () => {
  afterEach(() => {
    // The server test hides `window`; setup.ts restores it after this hook.
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
  });

  it('retries once after a successful refresh', async () => {
    const fetchMock = stubRoutes([unauthorized, () => jsonResponse({ ok: true })], () =>
      jsonResponse({ user: {} }),
    );

    await expect(apiFetch('/api/v1/auth/me')).resolves.toEqual({ ok: true });

    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls).toEqual(['/api/v1/auth/me', '/api/v1/auth/refresh', '/api/v1/auth/me']);
  });

  it('parallel 401s trigger one refresh', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const fetchMock = stubFetch((...args: unknown[]) => {
      const url = String(args[0]);
      if (url === '/api/v1/auth/refresh') return gate.then(() => jsonResponse({}));
      calls += 1;
      return Promise.resolve(calls <= 2 ? unauthorized() : jsonResponse({ ok: true }));
    });

    const both = Promise.all([apiFetch('/api/v1/a'), apiFetch('/api/v1/b')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await expect(both).resolves.toEqual([{ ok: true }, { ok: true }]);

    const refreshCalls = fetchMock.mock.calls.filter(
      (call) => String(call[0]) === '/api/v1/auth/refresh',
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it('does not refresh for /api/v1/auth/login', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(
        jsonResponse({ error: { code: 'INVALID_CREDENTIALS', message: 'Wrong' } }, 401),
      ),
    );

    const error = await catchError(apiFetch('/api/v1/auth/login', { method: 'POST', body: '{}' }));

    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('redirects to /login when refresh fails on a protected page', async () => {
    window.history.replaceState(null, '', '/account/bookings?page=2');
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    stubRoutes([unauthorized], () => unauthorized());

    const error = await catchError(apiFetch('/api/v1/bookings'));

    expect(error.status).toBe(401);
    expect(assign).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent('/account/bookings?page=2')}`,
    );
  });

  it('does not redirect on a public page', async () => {
    window.history.replaceState(null, '', '/shops');
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    stubRoutes([unauthorized], () => unauthorized());

    const error = await catchError(apiFetch('/api/v1/auth/me'));

    expect(error.status).toBe(401);
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not retry on the server', async () => {
    vi.stubGlobal('window', undefined);
    const fetchMock = stubFetch(() => Promise.resolve(unauthorized()));

    const error = await catchError(apiFetch('/api/v1/auth/me'));

    expect(error.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/^http.*\/api\/v1\/auth\/me$/);
  });
});
