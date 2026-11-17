import { existsSync } from 'node:fs';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

/** Env vars validated at startup. Later phases add the vars they need here. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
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

/**
 * Loads the repo-root `.env` for local dev (real env vars win).
 * Searches the current directory and up to three parents, so it works from the repo root,
 * from `apps/api` (npm workspace scripts) and from `apps/api/dist`.
 */
export function loadDotenvFile(startDir: string = process.cwd()): void {
  let dir = startDir;
  for (let i = 0; i < 4; i += 1) {
    const file = path.join(dir, '.env');
    if (existsSync(file)) {
      loadDotenv({ path: file, quiet: true });
      return;
    }
    dir = path.dirname(dir);
  }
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
