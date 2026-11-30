import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import * as schema from './schema';

const PING_TIMEOUT_MS = 2000;

/** Shared connection pool, used by Drizzle and the health check. */
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  // Serverless Postgres (Neon) can take over 10 s to wake up on a cold connection. The health ping keeps its own 2 s limit.
  // Tests on the shared remote branch wait longer, so one slow wake-up does not fail a whole file's beforeAll.
  connectionTimeoutMillis: env.NODE_ENV === 'test' ? 30_000 : 20_000,
});

// An idle client error must not crash the process.
pool.on('error', (error) => {
  logger.warn({ message: error.message }, 'Idle database client error');
});

/** Drizzle instance. TypeScript keys are camelCase, columns snake_case. */
export const db = drizzle({ client: pool, schema, casing: 'snake_case' });

export type Db = typeof db;
/** The `tx` handed to a `db.transaction(async (tx) => ...)` callback. */
export type DbTx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Repositories accept either, so services can run them inside a transaction. */
export type DbOrTx = Db | DbTx;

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
