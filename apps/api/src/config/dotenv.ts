import { existsSync } from 'node:fs';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';

/**
 * Loads the repo-root `.env` for local dev (real env vars win).
 * Searches the current directory and up to three parents, so it works from the repo root,
 * from `apps/api` (npm workspace scripts) and from `apps/api/dist`.
 * Kept free of env validation so tooling (drizzle.config.ts, seed guard) can import it.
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
