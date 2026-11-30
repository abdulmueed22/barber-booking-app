import { z } from 'zod';
import { EMBEDDING_DIMENSIONS } from '../db/schema/embedding';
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
  /** Email delivery (Phase 8). `console` logs instead of sending. */
  EMAIL_PROVIDER: z.enum(['console', 'resend', 'smtp']).default('console'),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(1, 'Set a sender such as "Barber Booking <no-reply@example.com>"')
    .default('Barber Booking <no-reply@example.com>'),
  RESEND_API_KEY: optionalString,
  SMTP_HOST: optionalString,
  SMTP_PORT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(65_535).optional(),
  ),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  /** Shared secret for `POST /jobs/*` (x-cron-secret). Jobs answer 503 when it is not set. */
  CRON_SECRET: optionalString,
  /** 1 runs the reminder job every 15 minutes in-process (development only). */
  ENABLE_LOCAL_CRON: z.enum(['0', '1']).default('0'),
  /** RAG chatbot (Phase 10). `fake` = deterministic local models, refused in production. */
  LLM_PROVIDER: z.enum(['gemini', 'groq', 'fake']).default('gemini'),
  /** Primary chat model name (never hard-coded in code). */
  LLM_MODEL: optionalString,
  /** Gemini key: chat when the provider is gemini, and embeddings for every real provider. */
  GOOGLE_API_KEY: optionalString,
  GROQ_API_KEY: optionalString,
  /** Groq chat model: the fallback when Gemini is down or out of quota, or the primary when LLM_PROVIDER=groq. */
  GROQ_MODEL: optionalString,
  EMBEDDING_MODEL: z.string().trim().min(1).default('gemini-embedding-001'),
  /** Must match the `document_chunks.embedding` column (vector(768)). */
  EMBEDDING_DIM: z.coerce.number().int().default(EMBEDDING_DIMENSIONS),
  /** Best cosine similarity below this answers "I don't know" (ARCHITECTURE §11). */
  CHAT_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.55),
  /** Google sign-in (task 11.6, OAuth web client). Both or neither; empty = the feature is off. */
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
});

const SMTP_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'] as const;
/** The `.env.example` placeholder; fine for development, refused in production. */
export const CRON_SECRET_PLACEHOLDER = 'change-me';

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
  if ((value.GOOGLE_CLIENT_ID === undefined) !== (value.GOOGLE_CLIENT_SECRET === undefined)) {
    const missing =
      value.GOOGLE_CLIENT_ID === undefined ? 'GOOGLE_CLIENT_ID' : 'GOOGLE_CLIENT_SECRET';
    ctx.addIssue({
      code: 'custom',
      path: [missing],
      message: 'Set both Google sign-in variables or neither',
    });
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
  if (value.EMAIL_PROVIDER === 'resend' && value.RESEND_API_KEY === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['RESEND_API_KEY'],
      message: 'Required when EMAIL_PROVIDER is resend',
    });
  }
  if (value.EMAIL_PROVIDER === 'smtp') {
    for (const key of SMTP_KEYS.filter((k) => value[k] === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: 'Required when EMAIL_PROVIDER is smtp',
      });
    }
  }
  if (value.EMBEDDING_DIM !== EMBEDDING_DIMENSIONS) {
    ctx.addIssue({
      code: 'custom',
      path: ['EMBEDDING_DIM'],
      message: `Must be ${EMBEDDING_DIMENSIONS}, the size of the document_chunks.embedding column`,
    });
  }
  if (value.NODE_ENV === 'production' && value.LLM_PROVIDER === 'fake') {
    ctx.addIssue({
      code: 'custom',
      path: ['LLM_PROVIDER'],
      message: 'fake is not allowed in production',
    });
  }
  if (value.LLM_PROVIDER === 'groq' && value.GROQ_API_KEY === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['GROQ_API_KEY'],
      message: 'Required when LLM_PROVIDER is groq',
    });
  }
  const cron = value.CRON_SECRET;
  if (value.NODE_ENV === 'production') {
    if (cron === undefined) {
      ctx.addIssue({ code: 'custom', path: ['CRON_SECRET'], message: 'Required in production' });
    } else if (cron === CRON_SECRET_PLACEHOLDER) {
      ctx.addIssue({
        code: 'custom',
        path: ['CRON_SECRET'],
        message: 'Replace the change-me placeholder in production',
      });
    }
  }
  // The placeholder is allowed outside production so a fresh .env from .env.example starts.
  if (cron !== undefined && cron !== CRON_SECRET_PLACEHOLDER && cron.length < 16) {
    ctx.addIssue({ code: 'custom', path: ['CRON_SECRET'], message: 'Use at least 16 characters' });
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
