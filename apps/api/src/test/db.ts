import { db, type DbTx } from '../db/client';

/**
 * DB-backed tests need a real Postgres at DATABASE_URL. CI always sets RUN_DB_TESTS=1.
 * Locally: put your database URL in .env and set RUN_DB_TESTS=1.
 */
export const runDbTests = process.env.RUN_DB_TESTS === '1';

class Rollback extends Error {}

/** Runs `fn` in a transaction that is always rolled back, so a test leaves no rows behind. */
export async function withRollback(fn: (tx: DbTx) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback('rollback');
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

/** Runs `fn` in a savepoint and returns the Postgres error it throws (or fails if none). */
export async function expectPgError(
  tx: DbTx,
  fn: (tx: DbTx) => Promise<unknown>,
): Promise<{ code?: string; constraint?: string }> {
  try {
    await tx.transaction(async (sp) => {
      await fn(sp);
    });
  } catch (error) {
    return pgErrorOf(error);
  }
  throw new Error('Expected a Postgres error, but the statement succeeded');
}

/** Drizzle wraps driver errors; the pg error is the error itself or its `cause`. */
export function pgErrorOf(error: unknown): { code?: string; constraint?: string } {
  let current: unknown = error;
  for (let i = 0; i < 3 && current; i += 1) {
    if (typeof current === 'object' && current !== null && 'code' in current) {
      const { code, constraint } = current as { code?: unknown; constraint?: unknown };
      if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) {
        return { code, constraint: typeof constraint === 'string' ? constraint : undefined };
      }
    }
    current = (current as { cause?: unknown }).cause;
  }
  return {};
}
