import { userRoleSchema, type UserRole } from '@barber/shared';
import { jwtVerify } from 'jose';
import { NextResponse, type NextRequest } from 'next/server';
import { isGuestOnly, postAuthTarget, requiredRoleFor } from '@/lib/auth-routes';

/** Must match apps/api/src/lib/tokens.ts. */
const ISSUER = 'barber-api';
const AUDIENCE = 'barber-web';
const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';
const REFRESH_TIMEOUT_MS = 3000;

export type ProxyDeps = {
  secret: string;
  apiUrl: string;
  fetch?: typeof fetch;
};

export type Decision = 'allow' | 'login' | 'forbidden' | 'home';

/** What to do with a path for a role (null = logged out). Pure, so it is easy to test. */
export function decide(pathname: string, role: UserRole | null): Decision {
  if (isGuestOnly(pathname)) return role ? 'home' : 'allow';
  const needed = requiredRoleFor(pathname);
  if (!needed) return 'allow';
  if (!role) return 'login';
  return role === needed ? 'allow' : 'forbidden';
}

/** The role in a valid access token, or null for a missing, expired or forged one. */
export async function verifyRole(
  token: string | undefined,
  secret: string,
): Promise<UserRole | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const role = userRoleSchema.safeParse(payload.role);
    return role.success ? role.data : null;
  } catch {
    return null;
  }
}

function cookieValue(setCookies: string[], name: string): string | undefined {
  const line = setCookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!line) return undefined;
  const value = line.slice(name.length + 1).split(';')[0] ?? '';
  return value ? decodeURIComponent(value) : undefined;
}

/** Calls the API's refresh route with the refresh cookie. Returns the new Set-Cookie lines or null. */
async function refreshSession(refreshToken: string, deps: ProxyDeps): Promise<string[] | null> {
  try {
    const response = await (deps.fetch ?? fetch)(`${deps.apiUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { cookie: `${REFRESH_COOKIE}=${refreshToken}`, accept: 'application/json' },
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const setCookies = response.headers.getSetCookie();
    return cookieValue(setCookies, ACCESS_COOKIE) ? setCookies : null;
  } catch {
    return null;
  }
}

function loginRedirect(req: NextRequest): NextResponse {
  const url = new URL('/login', req.url);
  url.searchParams.set('next', `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.redirect(url);
}

/** Builds the response for a decision. `role` is known for every decision except 'login'. */
function respond(req: NextRequest, decision: Decision, role: UserRole | null): NextResponse {
  switch (decision) {
    case 'login':
      return loginRedirect(req);
    case 'forbidden':
      return NextResponse.redirect(new URL('/403', req.url));
    case 'home':
      // A logged-in user on /login or /register goes to a safe ?next= (the form's router.refresh() can
      // re-request /register?next=… with the new cookie before its router.replace() lands), else home.
      return NextResponse.redirect(
        new URL(postAuthTarget(req.nextUrl.searchParams.get('next'), role ?? 'customer'), req.url),
      );
    default:
      return NextResponse.next();
  }
}

/**
 * Route protection for /account, /book, /barber, /admin and the guest-only pages (ARCHITECTURE §6).
 * UX only: the API is the real gate. An expired access token with a valid refresh cookie is
 * refreshed here, so a page load never shows the login page while the session is still alive.
 */
export async function handleAuth(req: NextRequest, deps: ProxyDeps): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  const role = await verifyRole(req.cookies.get(ACCESS_COOKIE)?.value, deps.secret);
  if (role) return respond(req, decide(pathname, role), role);

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const setCookies = refreshToken ? await refreshSession(refreshToken, deps) : null;

  if (!setCookies) {
    const decision = decide(pathname, null);
    const response = respond(req, decision, null);
    if (refreshToken && decision === 'login') {
      response.cookies.delete(ACCESS_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);
    }
    return response;
  }

  const newAccess = cookieValue(setCookies, ACCESS_COOKIE)!;
  const newRole = await verifyRole(newAccess, deps.secret);
  const decision = decide(pathname, newRole);

  let response: NextResponse;
  if (decision === 'allow') {
    // Server components in this same request should see the fresh cookies.
    const headers = new Headers(req.headers);
    const cookies = new Map(req.cookies.getAll().map((c) => [c.name, c.value]));
    cookies.set(ACCESS_COOKIE, newAccess);
    const newRefresh = cookieValue(setCookies, REFRESH_COOKIE);
    if (newRefresh) cookies.set(REFRESH_COOKIE, newRefresh);
    headers.set('cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    response = NextResponse.next({ request: { headers } });
  } else {
    response = respond(req, decision, newRole);
  }
  for (const line of setCookies) response.headers.append('set-cookie', line);
  return response;
}
