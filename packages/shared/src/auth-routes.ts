/** Route and redirect rules shared by the web app (proxy, login) and the API (Google sign-in, task 11.6). */
import type { UserRole } from './enums';

/** Areas that need a logged-in user of one role (ARCHITECTURE §6). Used by proxy.ts and apiFetch. */
export const PROTECTED_PREFIXES: ReadonlyArray<{ prefix: string; role: UserRole }> = [
  { prefix: '/account', role: 'customer' },
  { prefix: '/book', role: 'customer' },
  { prefix: '/barber', role: 'barber' },
  { prefix: '/admin', role: 'admin' },
];

/** Pages only guests should see; logged-in users are sent home. */
export const GUEST_ONLY_PATHS: readonly string[] = ['/login', '/register'];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** The role a path needs, or null for public paths. `/barbershop` does not match `/barber`. */
export function requiredRoleFor(pathname: string): UserRole | null {
  return PROTECTED_PREFIXES.find(({ prefix }) => matchesPrefix(pathname, prefix))?.role ?? null;
}

export function isGuestOnly(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((path) => matchesPrefix(pathname, path));
}

/** Where each role lands after logging in. */
export function homeFor(role: UserRole): string {
  switch (role) {
    case 'barber':
      return '/barber';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

/**
 * Returns `value` only if it is a same-site path, so `?next=` can never redirect off the site.
 * Rejects `//host`, `/\host`, absolute URLs and the guest-only pages.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/')) return null;
  if (value.startsWith('//') || value.startsWith('/\\')) return null;
  // Control characters (tabs, newlines) can sneak a different host past some parsers.
  if ([...value].some((char) => char.charCodeAt(0) < 32)) return null;
  const pathname = value.split(/[?#]/)[0] ?? '';
  if (isGuestOnly(pathname)) return null;
  return value;
}

/** After login or sign up: `next` when it is safe and the role may open it, else the role's home. */
export function postAuthTarget(next: string | null | undefined, role: UserRole): string {
  const safe = safeNext(next);
  if (safe) {
    const needed = requiredRoleFor(safe.split(/[?#]/)[0] ?? '');
    if (needed === null || needed === role) return safe;
  }
  return homeFor(role);
}
