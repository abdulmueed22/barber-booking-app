import { GoogleOAuthError, type GoogleOAuth, type GoogleProfile } from '../lib/google-oauth';

/**
 * Test double for Google (task 11.6). `authUrl` points at a fake host and echoes the parameters; each code passed
 * to `exchangeCode` maps to a profile registered with `codes.set(code, profile)`. Unknown codes throw.
 */
export function createFakeGoogle(): GoogleOAuth & {
  codes: Map<string, GoogleProfile>;
  calls: { code: string; codeVerifier: string; redirectUri: string }[];
} {
  const codes = new Map<string, GoogleProfile>();
  const calls: { code: string; codeVerifier: string; redirectUri: string }[] = [];
  return {
    codes,
    calls,
    authUrl({ state, codeChallenge, redirectUri }) {
      const url = new URL('https://accounts.google.test/auth');
      url.search = new URLSearchParams({
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        redirect_uri: redirectUri,
      }).toString();
      return url.toString();
    },
    exchangeCode(input) {
      calls.push(input);
      const profile = codes.get(input.code);
      return profile
        ? Promise.resolve(profile)
        : Promise.reject(new GoogleOAuthError('fake_unknown_code'));
    },
  };
}
