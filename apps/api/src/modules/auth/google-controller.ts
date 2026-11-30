import { createHmac, timingSafeEqual } from 'node:crypto';
import { postAuthTarget, safeNext } from '@barber/shared';
import type { CookieOptions, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { codeChallengeOf, type GoogleOAuth } from '../../lib/google-oauth';
import { generateOpaqueToken } from '../../lib/tokens';
import { setAuthCookies } from './cookies';
import { GoogleSignInRefused, type AuthService, type GoogleRefusal } from './service';

export const STATE_COOKIE = 'oauth_state';
const STATE_PATH = '/api/v1/auth/google';
const STATE_TTL_MS = 10 * 60_000;

type OAuthState = {
  state: string;
  verifier: string;
  next: string | null;
  role: 'customer' | 'barber';
  exp: number;
};

export const googleStartQuerySchema = z.object({
  next: z.string().max(512).optional(),
  role: z.enum(['customer', 'barber']).optional(),
});

function stateCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: STATE_PATH,
    secure: env.NODE_ENV === 'production',
  };
}

const mac = (body: string) =>
  createHmac('sha256', env.JWT_REFRESH_SECRET).update(`oauth_state:${body}`).digest('base64url');

/** `<base64url json>.<hmac>`: the browser holds the state and PKCE verifier, but cannot forge them. */
export function signState(state: OAuthState): string {
  const body = Buffer.from(JSON.stringify(state)).toString('base64url');
  return `${body}.${mac(body)}`;
}

export function readState(value: unknown, now = Date.now()): OAuthState | null {
  if (typeof value !== 'string') return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  const expected = Buffer.from(mac(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as OAuthState;
    return parsed.exp > now ? parsed : null;
  } catch {
    return null;
  }
}

const loginError = (reason: GoogleRefusal) => `/login?error=${reason}`;

const googleDisabled = () =>
  new AppError(503, 'GOOGLE_DISABLED', 'Sign in with Google is not available');

/** Task 11.6. Every failure on the callback is a redirect to /login, never JSON: it is a browser navigation. */
export function createGoogleController({
  google,
  service,
  logger,
  appUrl = env.APP_URL,
}: {
  google: GoogleOAuth | null;
  service: AuthService;
  logger: Logger;
  appUrl?: string;
}) {
  // The Next.js origin, so the cookies set on the callback are first-party (ARCHITECTURE §6).
  const redirectUri = `${appUrl.replace(/\/+$/, '')}/api/v1/auth/google/callback`;

  const providers: RequestHandler = (_req, res) => {
    res.json({ data: { google: google !== null } });
  };

  const start: RequestHandler = (req, res) => {
    if (!google) throw googleDisabled();
    const query = req.validated!.query as z.infer<typeof googleStartQuerySchema>;
    if (query.next !== undefined && safeNext(query.next) === null) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid next path', {
        formErrors: [],
        fieldErrors: { next: ['Use a path on this site'] },
      });
    }
    const state: OAuthState = {
      state: generateOpaqueToken(32),
      verifier: generateOpaqueToken(48),
      next: query.next ?? null,
      role: query.role ?? 'customer',
      exp: Date.now() + STATE_TTL_MS,
    };
    res.cookie(STATE_COOKIE, signState(state), { ...stateCookieOptions(), maxAge: STATE_TTL_MS });
    res.redirect(
      302,
      google.authUrl({
        state: state.state,
        codeChallenge: codeChallengeOf(state.verifier),
        redirectUri,
      }),
    );
  };

  const callback: RequestHandler = async (req, res) => {
    if (!google) throw googleDisabled();
    const saved = readState((req.cookies as Record<string, unknown> | undefined)?.[STATE_COOKIE]);
    res.clearCookie(STATE_COOKIE, stateCookieOptions());
    const { code, state, error } = req.query;
    if (
      error !== undefined ||
      typeof code !== 'string' ||
      typeof state !== 'string' ||
      !saved ||
      saved.state.length !== state.length ||
      !timingSafeEqual(Buffer.from(saved.state), Buffer.from(state))
    ) {
      logger.info(
        { event: 'auth_google_rejected', reason: error ? 'provider_error' : 'bad_state' },
        'auth_google_rejected',
      );
      res.redirect(302, loginError('google_failed'));
      return;
    }
    let profile;
    try {
      profile = await google.exchangeCode({ code, codeVerifier: saved.verifier, redirectUri });
    } catch (err) {
      // Never log the code or tokens; the error name is enough.
      logger.warn(
        {
          event: 'auth_google_exchange_failed',
          err: err instanceof Error ? err.message : typeof err,
        },
        'auth_google_exchange_failed',
      );
      res.redirect(302, loginError('google_failed'));
      return;
    }
    try {
      const { user, session, outcome } = await service.googleSignIn(profile, saved.role);
      setAuthCookies(res, session);
      logger.info({ event: 'auth_google_login', userId: user.id, outcome }, 'auth_google_login');
      res.redirect(302, postAuthTarget(saved.next, user.role));
    } catch (err) {
      if (err instanceof GoogleSignInRefused) {
        if (err.reason === 'google_admin') {
          logger.warn(
            { event: 'auth_google_admin_refused', userId: err.userId },
            'auth_google_admin_refused',
          );
        }
        res.redirect(302, loginError(err.reason));
        return;
      }
      throw err;
    }
  };

  return { providers, start, callback };
}
