import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  codeChallengeOf,
  createGoogleOAuth,
  verifyGoogleIdToken,
  type GoogleOAuth,
} from './google-oauth';

const CLIENT_ID = 'client-123.apps.googleusercontent.com';
let keys: ReturnType<typeof createLocalJWKSet>;
let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

async function idToken(
  claims: Record<string, unknown>,
  options: { iss?: string; aud?: string } = {},
) {
  return new SignJWT({
    email: 'ali@example.com',
    email_verified: true,
    name: 'Ali Hassan',
    ...claims,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(options.iss ?? 'https://accounts.google.com')
    .setAudience(options.aud ?? CLIENT_ID)
    .setSubject('google-sub-1')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

describe('Google OAuth client', () => {
  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
    keys = createLocalJWKSet({ keys: [jwk] });
  });

  it('verifies a valid ID token and maps the claims', async () => {
    const profile = await verifyGoogleIdToken(await idToken({ email: 'Ali@Example.com' }), {
      clientId: CLIENT_ID,
      keys,
    });
    expect(profile).toEqual({
      sub: 'google-sub-1',
      email: 'ali@example.com',
      emailVerified: true,
      name: 'Ali Hassan',
      picture: null,
    });
  });

  it('rejects a token for another client (audience)', async () => {
    await expect(
      verifyGoogleIdToken(await idToken({}, { aud: 'someone-else' }), {
        clientId: CLIENT_ID,
        keys,
      }),
    ).rejects.toThrow();
  });

  it('rejects a token from another issuer', async () => {
    await expect(
      verifyGoogleIdToken(await idToken({}, { iss: 'https://evil.example' }), {
        clientId: CLIENT_ID,
        keys,
      }),
    ).rejects.toThrow();
  });

  it('builds the auth URL with an S256 challenge and exchanges the code with the verifier', async () => {
    const token = await idToken({});
    const fetchFn = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ id_token: token }), { status: 200 }));
    const google: GoogleOAuth = createGoogleOAuth({
      clientId: CLIENT_ID,
      clientSecret: 'secret',
      fetchFn,
      keys,
    });
    const url = new URL(
      google.authUrl({
        state: 's1',
        codeChallenge: codeChallengeOf('v1'),
        redirectUri: 'http://x/cb',
      }),
    );
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe(codeChallengeOf('v1'));
    expect(url.searchParams.get('scope')).toBe('openid email profile');

    const profile = await google.exchangeCode({
      code: 'c1',
      codeVerifier: 'v1',
      redirectUri: 'http://x/cb',
    });
    expect(profile.sub).toBe('google-sub-1');
    const body = new URLSearchParams((fetchFn.mock.calls[0]![1] as { body: string }).body);
    expect(body.get('code_verifier')).toBe('v1');
    expect(body.get('grant_type')).toBe('authorization_code');
  });

  it('throws when the token endpoint fails', async () => {
    const google = createGoogleOAuth({
      clientId: CLIENT_ID,
      clientSecret: 'secret',
      fetchFn: vi.fn().mockResolvedValue(new Response('{}', { status: 400 })),
      keys,
    });
    await expect(
      google.exchangeCode({ code: 'c', codeVerifier: 'v', redirectUri: 'http://x/cb' }),
    ).rejects.toThrow('token_endpoint_400');
  });
});
