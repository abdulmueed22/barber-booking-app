export class SeedRefusedError extends Error {
  override name = 'SeedRefusedError';
}

export const SEED_REFUSED_MESSAGE =
  'Refusing to seed: this deletes all data. Set SEED_ALLOW_RESET=1 to continue.';

/** The seed truncates every table, so production needs an explicit opt-in. */
export function assertSeedAllowed(env: { NODE_ENV?: string; SEED_ALLOW_RESET?: string }): void {
  if (env.NODE_ENV === 'production' && env.SEED_ALLOW_RESET !== '1') {
    throw new SeedRefusedError(SEED_REFUSED_MESSAGE);
  }
}

export const DEFAULT_DEMO_PASSWORD = 'Demo@12345';

/** Demo-only password for every seeded account (`SEED_DEMO_PASSWORD`, default `Demo@12345`). */
export function seedPassword(env: { SEED_DEMO_PASSWORD?: string }): string {
  const value = env.SEED_DEMO_PASSWORD?.trim();
  return value ? value : DEFAULT_DEMO_PASSWORD;
}
