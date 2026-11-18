import { z } from 'zod';
import { loadDotenvFile } from './dotenv';

export { loadDotenvFile };

/** `KEY=` in .env arrives as an empty string; treat it as not set. */
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const CLOUDINARY_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

/** Env vars validated at startup. Later phases add the vars they need here. */
const envObject = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** HS256 key for access JWTs. Shared with the web app's proxy.ts. */
  JWT_ACCESS_SECRET: z.string().min(32, 'Use at least 32 characters'),
  /** HMAC key for hashing refresh and reset tokens before they are stored. */
  JWT_REFRESH_SECRET: z.string().min(32, 'Use at least 32 characters'),
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(12),
  /** Express `trust proxy` hops, so req.ip is the browser's IP (1 = the Next.js rewrite). */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  /** Cloudinary signed uploads (Phase 3). All three or none; required in production. */
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  /** Nominatim usage policy: an app name with a contact address. Required in production. */
  NOMINATIM_USER_AGENT: optionalString,
  /** Nominatim `countrycodes` filter for address search. */
  GEOCODE_COUNTRY_CODES: z
    .string()
    .regex(/^[a-z]{2}(,[a-z]{2})*$/, 'Use ISO country codes such as pk or pk,ae')
    .default('pk'),
});

export const DEFAULT_NOMINATIM_USER_AGENT = 'barber-booking-dev';

export const envSchema = envObject.superRefine((value, ctx) => {
  const set = CLOUDINARY_KEYS.filter((key) => value[key] !== undefined);
  if (set.length > 0 && set.length < CLOUDINARY_KEYS.length) {
    for (const key of CLOUDINARY_KEYS.filter((k) => value[k] === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: 'Set all three Cloudinary variables or none',
      });
    }
  }
  if (value.NODE_ENV === 'production' && value.NOMINATIM_USER_AGENT === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['NOMINATIM_USER_AGENT'],
      message: 'Required in production',
    });
  }
  if (value.NODE_ENV === 'production' && set.length === 0) {
    for (const key of CLOUDINARY_KEYS) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Required in production' });
    }
  }
});

export type Env = Readonly<z.infer<typeof envSchema>>;

export class EnvError extends Error {
  override name = 'EnvError';
}

/** Pure parser: throws EnvError listing each bad key and its issue, never the value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
    );
    throw new EnvError(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  return Object.freeze(result.data);
}

function loadEnv(): Env {
  loadDotenvFile();
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvError) {
      // eslint-disable-next-line no-console -- the logger needs a valid env, so print directly and stop
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

export const env: Env = loadEnv();
