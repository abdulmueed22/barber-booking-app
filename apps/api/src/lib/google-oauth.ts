import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Google sign-in, OAuth 2.0 authorization code flow with PKCE (task 11.6). Express does the whole flow; no
 * NextAuth (ARCHITECTURE §3). The ID token from the token endpoint is verified against Google's published keys.
 */
export type GoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
};

export interface GoogleOAuth {
  authUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  /** Exchanges the one-time code and returns the verified ID-token claims. Throws on any failure. */
  exchangeCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<GoogleProfile>;
}

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const TOKEN_TIMEOUT_MS = 10_000;

/** S256 PKCE challenge of a verifier. */
export function codeChallengeOf(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export class GoogleOAuthError extends Error {
  override name = 'GoogleOAuthError';
}

/** Checks signature, issuer, audience and expiry, then maps the claims. */
export async function verifyGoogleIdToken(
  idToken: string,
  { clientId, keys }: { clientId: string; keys: JWTVerifyGetKey },
): Promise<GoogleProfile> {
  const { payload } = await jwtVerify(idToken, keys, { issuer: ISSUERS, audience: clientId });
  if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
    throw new GoogleOAuthError('id_token_missing_claims');
  }
  const name =
    typeof payload.name === 'string' && payload.name.trim() ? payload.name : payload.email;
  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: name.trim().slice(0, 100),
    picture: typeof payload.picture === 'string' ? payload.picture : null,
  };
}

export function createGoogleOAuth({
  clientId,
  clientSecret,
  fetchFn = fetch,
  keys = createRemoteJWKSet(new URL(JWKS_URL)),
}: {
  clientId: string;
  clientSecret: string;
  fetchFn?: typeof fetch;
  keys?: JWTVerifyGetKey;
}): GoogleOAuth {
  return {
    authUrl({ state, codeChallenge, redirectUri }) {
      const url = new URL(AUTH_ENDPOINT);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      }).toString();
      return url.toString();
    },

    async exchangeCode({ code, codeVerifier, redirectUri }) {
      const res = await fetchFn(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        }).toString(),
        signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
      });
      // Never log the body: it holds tokens.
      if (!res.ok) throw new GoogleOAuthError(`token_endpoint_${res.status}`);
      const body = (await res.json()) as { id_token?: unknown };
      if (typeof body.id_token !== 'string') throw new GoogleOAuthError('token_without_id_token');
      return verifyGoogleIdToken(body.id_token, { clientId, keys });
    },
  };
}
