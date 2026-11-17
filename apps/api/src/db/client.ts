import pg from 'pg';
import { env } from '../config/env';
import { logger } from '../lib/logger';

const PING_TIMEOUT_MS = 2000;

/** Shared connection pool. Task 1.1 wraps it with Drizzle. */
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: PING_TIMEOUT_MS,
});

// An idle client error must not crash the process.
pool.on('error', (error) => {
  logger.warn({ message: error.message }, 'Idle database client error');
});

/** Resolves when the database answers `select 1` within 2 s, otherwise rejects. */
export async function pingDb(): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Database ping timed out')), PING_TIMEOUT_MS);
  });
  try {
    await Promise.race([pool.query('select 1'), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
