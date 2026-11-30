'use client';

import type { RegisterRole } from '@barber/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { safeNext } from '@/lib/auth-routes';

type Providers = { data: { google: boolean } };

/**
 * Google's multicolour "G" (task 11.6). Google's branding rules require these exact colours, so this file is the one
 * agreed exception to "no raw hex in components" (spec 11.6).
 */
function GoogleG() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

export function googleStartHref(next: string | null, role?: RegisterRole): string {
  const params = new URLSearchParams();
  const safe = safeNext(next);
  if (safe) params.set('next', safe);
  if (role) params.set('role', role);
  const query = params.toString();
  return `/api/v1/auth/google${query ? `?${query}` : ''}`;
}

/** "Continue with Google" above an "or" divider; renders nothing while the provider is off (task 11.6). */
export function GoogleSignIn({ next, role }: { next: string | null; role?: RegisterRole }) {
  const providers = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => api.get<Providers>('/api/v1/auth/providers'),
    staleTime: 60 * 60_000,
  });
  if (!providers.data?.data.google) return null;
  return (
    <div className="flex flex-col gap-4">
      {/* A full navigation, not fetch: the API answers with a redirect to Google. */}
      <a
        href={googleStartHref(next, role)}
        className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-input bg-card px-4 font-medium text-card-foreground shadow-sm transition-colors duration-200 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
      >
        <GoogleG />
        Continue with Google
      </a>
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}

/** `/login?error=…` from the Google callback. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_failed: 'Signing in with Google did not work. Please try again.',
  google_email_unverified:
    'Your Google email is not verified. Verify it with Google or sign up with email.',
  google_admin: 'Admin accounts sign in with email and password.',
  account_disabled: 'This account has been deactivated. Contact support.',
};
