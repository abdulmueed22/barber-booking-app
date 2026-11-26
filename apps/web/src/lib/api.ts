import { isApiErrorBody, type ErrorCode } from '@barber/shared';
import { requiredRoleFor } from '@/lib/auth-routes';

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

/** Auth routes whose 401 means "wrong input" or "no session", so they never trigger a refresh. */
const NO_REFRESH_PATHS = new Set(
  ['login', 'register', 'refresh', 'logout', 'forgot-password', 'reset-password'].map(
    (name) => `/api/v1/auth/${name}`,
  ),
);

const isBrowser = () => typeof window !== 'undefined';

let refreshInFlight: Promise<boolean> | null = null;

/** One shared refresh request: parallel 401s wait for the same call. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch('/api/v1/auth/refresh', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/** Browser navigation, as an object so tests can spy on it (jsdom's location cannot be replaced). */
export const navigation = {
  assign: (url: string) => window.location.assign(url),
};

/** The session is gone. On a protected page, send the user to log in and come back. */
function onAuthFailure(): void {
  const { pathname, search } = window.location;
  if (requiredRoleFor(pathname) !== null) {
    navigation.assign(`/login?next=${encodeURIComponent(`${pathname}${search}`)}`);
  }
}

async function send(url: string, init: RequestInit, headers: Headers): Promise<Response> {
  try {
    return await fetch(url, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server');
  }
}

/**
 * Fetch wrapper for the Express API. Always sends cookies and throws `ApiError` on failure.
 * In the browser, a 401 triggers one `POST /api/v1/auth/refresh` and one retry (ARCHITECTURE §6).
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = resolveUrl(path);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  // FormData (file uploads) sets its own multipart boundary.
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await send(url, init, headers);

  const pathOnly = path.split('?')[0] ?? path;
  if (response.status === 401 && isBrowser() && !NO_REFRESH_PATHS.has(pathOnly)) {
    if (await refreshSession()) {
      response = await send(url, init, headers);
    } else {
      onAuthFailure();
    }
  }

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
  /** Multipart upload (e.g. a knowledge-base file). */
  postForm: <T>(path: string, form: FormData) => apiFetch<T>(path, { method: 'POST', body: form }),
  patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiFetch<T>(path, withBody('PATCH', body, init)),
  put: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiFetch<T>(path, withBody('PUT', body, init)),
  delete: <T>(path: string, init?: RequestInit) => apiFetch<T>(path, { ...init, method: 'DELETE' }),
};
