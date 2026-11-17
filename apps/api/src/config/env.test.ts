import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from './env';

const DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/barber';

describe('parseEnv', () => {
  it('applies defaults for optional vars', () => {
    const env = parseEnv({ DATABASE_URL });

    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL,
      CORS_ORIGIN: 'http://localhost:3000',
      APP_URL: 'http://localhost:3000',
      LOG_LEVEL: 'info',
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('rejects a missing DATABASE_URL and names the key', () => {
    expect(() => parseEnv({})).toThrow(EnvError);
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects an invalid LOG_LEVEL', () => {
    expect(() => parseEnv({ DATABASE_URL, LOG_LEVEL: 'loud' })).toThrow(/LOG_LEVEL/);
  });

  it('never includes the value of a bad variable in the message', () => {
    let message = '';
    try {
      parseEnv({ DATABASE_URL: 'not a url with s3cret' });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('s3cret');
  });
});
