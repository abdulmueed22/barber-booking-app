import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
  verifyAccessToken,
} from './tokens';

const user = { id: '7d1c3a52-5a8e-4a3b-9f61-2f4b6f0e9a11', role: 'barber' as const };
const secret = process.env.JWT_ACCESS_SECRET!;

function expect401(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(401);
    expect((error as AppError).code).toBe('UNAUTHORIZED');
    return;
  }
  throw new Error('expected a 401');
}

describe('access tokens', () => {
  it('signAccessToken then verifyAccessToken returns id and role', () => {
    expect(verifyAccessToken(signAccessToken(user))).toEqual(user);
  });

  it('verifyAccessToken rejects an expired token', () => {
    const token = jwt.sign({ role: 'barber' }, secret, {
      algorithm: 'HS256',
      subject: user.id,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: -60,
    });
    expect401(() => verifyAccessToken(token));
  });

  it('rejects a token signed with another secret', () => {
    expect401(() => verifyAccessToken(signAccessToken(user, 'x'.repeat(40))));
  });

  it('rejects alg none', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(
      JSON.stringify({
        sub: user.id,
        role: 'admin',
        iss: ACCESS_TOKEN_ISSUER,
        aud: ACCESS_TOKEN_AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 600,
      }),
    ).toString('base64url');
    expect401(() => verifyAccessToken(`${header}.${body}.`));
  });

  it('rejects a payload with an unknown role', () => {
    const token = jwt.sign({ role: 'superuser' }, secret, {
      algorithm: 'HS256',
      subject: user.id,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: 60,
    });
    expect401(() => verifyAccessToken(token));
  });

  it('rejects a token with the wrong audience', () => {
    const token = jwt.sign({ role: 'barber' }, secret, {
      algorithm: 'HS256',
      subject: user.id,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: 'someone-else',
      expiresIn: 60,
    });
    expect401(() => verifyAccessToken(token));
  });

  it('rejects garbage', () => {
    expect401(() => verifyAccessToken('not-a-jwt'));
  });
});

describe('opaque tokens', () => {
  it('generateOpaqueToken returns 86 base64url chars for 64 bytes', () => {
    const token = generateOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{86}$/);
    expect(generateOpaqueToken()).not.toBe(token);
  });

  it('hashToken is deterministic and differs from the input', () => {
    const token = generateOpaqueToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
  });
});
