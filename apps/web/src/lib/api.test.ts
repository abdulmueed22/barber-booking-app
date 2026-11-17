import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(impl: () => Promise<Response>) {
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
