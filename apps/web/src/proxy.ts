import type { NextRequest } from 'next/server';
import { handleAuth } from '@/lib/proxy-auth';

// Next.js 16 calls this file `proxy.ts` (it was `middleware.ts`). It runs on the Node.js runtime.

/** Read per request: the root .env is loaded by next.config.mjs, which may run after this module. */
function accessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    // Fail loudly: never treat everyone as logged in or out because of a missing secret.
    throw new Error(
      'JWT_ACCESS_SECRET must be set (at least 32 characters) for apps/web/src/proxy.ts',
    );
  }
  return secret;
}

export function proxy(req: NextRequest) {
  return handleAuth(req, {
    secret: accessSecret(),
    apiUrl: process.env.API_URL ?? 'http://localhost:4000',
  });
}

// Only pages that need a role, plus the guest-only pages. /api, _next and static files never run it.
export const config = {
  matcher: [
    '/account/:path*',
    '/book/:path*',
    '/barber/:path*',
    '/admin/:path*',
    '/login',
    '/register',
  ],
};
