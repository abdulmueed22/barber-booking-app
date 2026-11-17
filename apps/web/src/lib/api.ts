import { isApiErrorBody, type ErrorCode } from '@barber/shared';

export type ApiErrorCode = ErrorCode | 'NETWORK_ERROR' | 'UNKNOWN_ERROR';

export class ApiError extends Error {
  override name = 'ApiError';

  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

function resolveUrl(path: string): string {
  if (!path.startsWith('/api/')) {
    throw new Error(`apiFetch path must start with /api/, got "${path}"`);
  }
  // Browser: relative URL, so requests go to the Next.js origin and the /api rewrite.
  if (typeof window !== 'undefined') return path;
  // Server components: call Express directly.
  return `${process.env.API_URL ?? 'http://localhost:4000'}${path}`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * Fetch wrapper for the Express API. Always sends cookies and throws `ApiError` on failure.
 * Task 2.4 adds a one-time `POST /api/v1/auth/refresh` and retry when a request returns 401.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = resolveUrl(path);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server');
  }

  // Task 2.4: on 401, refresh once and retry here.

  if (response.status === 204) return undefined as T;

  const body = await readJson(response);
  if (!response.ok) {
    if (isApiErrorBody(body)) {
      throw new ApiError(response.status, body.error.code, body.error.message, body.error.details);
    }
    throw new ApiError(response.status, 'UNKNOWN_ERROR', 'Unexpected response');
  }
  return body as T;
}

const withBody = (method: string, body: unknown, init?: RequestInit): RequestInit => ({
  ...init,
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  get: <T>(path: string, init?: RequestInit) => apiFetch<T>(path, { ...init, method: 'GET' }),
  post: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiFetch<T>(path, withBody('POST', body, init)),
  patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiFetch<T>(path, withBody('PATCH', body, init)),
  put: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiFetch<T>(path, withBody('PUT', body, init)),
  delete: <T>(path: string, init?: RequestInit) => apiFetch<T>(path, { ...init, method: 'DELETE' }),
};
