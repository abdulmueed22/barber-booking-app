import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from './env';

const DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/barber';
const JWT_ACCESS_SECRET = 'a'.repeat(32);
const JWT_REFRESH_SECRET = 'r'.repeat(32);
const base = { DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET };

describe('parseEnv', () => {
  it('applies defaults for optional vars', () => {
    const env = parseEnv(base);

    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL,
      CORS_ORIGIN: 'http://localhost:3000',
      APP_URL: 'http://localhost:3000',
      LOG_LEVEL: 'info',
      JWT_ACCESS_SECRET,
      JWT_REFRESH_SECRET,
      BCRYPT_COST: 12,
      TRUST_PROXY_HOPS: 1,
      GEOCODE_COUNTRY_CODES: 'pk',
      EMAIL_PROVIDER: 'console',
      EMAIL_FROM: 'Barber Booking <no-reply@example.com>',
      ENABLE_LOCAL_CRON: '0',
      LLM_PROVIDER: 'gemini',
      EMBEDDING_MODEL: 'gemini-embedding-001',
      EMBEDDING_DIM: 768,
      CHAT_MIN_SIMILARITY: 0.55,
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('rejects a missing DATABASE_URL and names the key', () => {
    expect(() => parseEnv({})).toThrow(EnvError);
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ JWT_ACCESS_SECRET, JWT_REFRESH_SECRET })).toThrow(/DATABASE_URL/);
  });

  it('treats empty Cloudinary vars as not set', () => {
    const env = parseEnv({
      ...base,
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
    });
    expect(env.CLOUDINARY_CLOUD_NAME).toBeUndefined();
  });

  it('cloudinary vars all or none', () => {
    expect(() => parseEnv({ ...base, CLOUDINARY_CLOUD_NAME: 'demo' })).toThrow(
      /CLOUDINARY_API_KEY: Set all three/,
    );
    const env = parseEnv({
      ...base,
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '123',
      CLOUDINARY_API_SECRET: 'secret',
    });
    expect(env.CLOUDINARY_CLOUD_NAME).toBe('demo');
  });

  it('cloudinary vars required in production', () => {
    expect(() => parseEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      /CLOUDINARY_CLOUD_NAME: Required in production/,
    );
  });

  it('nominatim user agent required in production', () => {
    expect(() =>
      parseEnv({
        ...base,
        NODE_ENV: 'production',
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: '1',
        CLOUDINARY_API_SECRET: 's',
      }),
    ).toThrow(/NOMINATIM_USER_AGENT: Required in production/);
  });

  it('rejects bad geocode country codes', () => {
    expect(() => parseEnv({ ...base, GEOCODE_COUNTRY_CODES: 'Pakistan' })).toThrow(
      /GEOCODE_COUNTRY_CODES/,
    );
  });

  it('rejects an invalid LOG_LEVEL', () => {
    expect(() => parseEnv({ ...base, LOG_LEVEL: 'loud' })).toThrow(/LOG_LEVEL/);
  });

  it('never includes the value of a bad variable in the message', () => {
    let message = '';
    try {
      parseEnv({ ...base, DATABASE_URL: 'not a url with s3cret' });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('s3cret');
  });

  it('rejects a JWT secret shorter than 32 chars', () => {
    expect(() => parseEnv({ ...base, JWT_ACCESS_SECRET: 'change-me' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
    expect(() => parseEnv({ ...base, JWT_REFRESH_SECRET: 'short' })).toThrow(/JWT_REFRESH_SECRET/);
  });

  it('requires both JWT secrets', () => {
    expect(() => parseEnv({ DATABASE_URL })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('BCRYPT_COST defaults to 12 and rejects values out of range', () => {
    expect(parseEnv(base).BCRYPT_COST).toBe(12);
    expect(() => parseEnv({ ...base, BCRYPT_COST: '3' })).toThrow(/BCRYPT_COST/);
  });

  it('TRUST_PROXY_HOPS defaults to 1', () => {
    expect(parseEnv(base).TRUST_PROXY_HOPS).toBe(1);
    expect(parseEnv({ ...base, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS).toBe(2);
  });

  describe('email and cron (Phase 8)', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '1',
      CLOUDINARY_API_SECRET: 's',
      NOMINATIM_USER_AGENT: 'app (ops@example.com)',
    };

    it('resend without RESEND_API_KEY fails', () => {
      expect(() => parseEnv({ ...base, EMAIL_PROVIDER: 'resend' })).toThrow(
        /RESEND_API_KEY: Required when EMAIL_PROVIDER is resend/,
      );
      expect(
        parseEnv({ ...base, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x' }).EMAIL_PROVIDER,
      ).toBe('resend');
    });

    it('smtp needs all four SMTP vars', () => {
      let message = '';
      try {
        parseEnv({ ...base, EMAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.com' });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toMatch(/SMTP_PORT: Required/);
      expect(message).toMatch(/SMTP_USER: Required/);
      expect(message).toMatch(/SMTP_PASS: Required/);
      expect(message).not.toMatch(/SMTP_HOST/);
      const env = parseEnv({
        ...base,
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'user',
        SMTP_PASS: 'pass',
      });
      expect(env.SMTP_PORT).toBe(587);
    });

    it('an empty EMAIL_FROM fails', () => {
      expect(() => parseEnv({ ...base, EMAIL_FROM: '  ' })).toThrow(/EMAIL_FROM/);
    });

    it('CRON_SECRET is required in production', () => {
      expect(() => parseEnv(prod)).toThrow(/CRON_SECRET: Required in production/);
      expect(parseEnv({ ...prod, CRON_SECRET: 'x'.repeat(32) }).CRON_SECRET).toBe('x'.repeat(32));
    });

    it('CRON_SECRET change-me is rejected in production', () => {
      expect(() => parseEnv({ ...prod, CRON_SECRET: 'change-me' })).toThrow(
        /CRON_SECRET: Replace the change-me placeholder/,
      );
      // A fresh .env copied from .env.example still starts in development.
      expect(parseEnv({ ...base, CRON_SECRET: 'change-me' }).CRON_SECRET).toBe('change-me');
    });

    it('CRON_SECRET shorter than 16 chars fails', () => {
      expect(() => parseEnv({ ...base, CRON_SECRET: 'short-secret' })).toThrow(
        /CRON_SECRET: Use at least 16 characters/,
      );
    });
  });
});
