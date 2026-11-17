import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { logger } from '../lib/logger';
import { db, pool } from './client';

const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Applies pending migrations in order. Already-applied files are skipped. */
async function main(): Promise<void> {
  try {
    await migrate(db, { migrationsFolder });
    logger.info('Migrations applied');
  } catch (error) {
    // Message only: never log the connection string.
    logger.error(
      { message: error instanceof Error ? error.message : 'unknown' },
      'Migration failed',
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

await main();
