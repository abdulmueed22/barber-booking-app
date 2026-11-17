/* eslint-disable no-console -- CLI script: prints a human-readable summary */
import { loadDotenvFile } from '../config/dotenv';
import {
  DEFAULT_DEMO_PASSWORD,
  SeedRefusedError,
  assertSeedAllowed,
  seedPassword,
} from './seed/guard';

/**
 * `npm run db:seed`: resets every application table and inserts demo data.
 * Never logs password hashes or DATABASE_URL.
 */
async function main(): Promise<void> {
  loadDotenvFile();
  try {
    assertSeedAllowed(process.env);
  } catch (error) {
    if (error instanceof SeedRefusedError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  // Imported after the guard so a refused run never builds a connection pool.
  const { db, pool } = await import('./client');
  const { runSeed } = await import('./seed/run');
  const { ADMIN, BARBERS, CUSTOMERS } = await import('./seed/data');
  const password = seedPassword(process.env);

  try {
    const counts = await runSeed(db, { now: new Date(), password });
    console.log('Seed complete. Rows per table:');
    console.table(counts);
    console.log('Demo accounts:');
    console.log(`  admin:    ${ADMIN.email}`);
    console.log(`  barber:   ${BARBERS[0]!.email} (owns Fade Studio)`);
    console.log(`  customer: ${CUSTOMERS[0]!.email}`);
    console.log(
      password === DEFAULT_DEMO_PASSWORD
        ? `  password: ${DEFAULT_DEMO_PASSWORD} (demo default; set SEED_DEMO_PASSWORD to change it)`
        : '  password: the value of SEED_DEMO_PASSWORD',
    );
  } catch (error) {
    const message = error instanceof Error ? describe(error) : 'unknown error';
    console.error(`Seed failed: ${message}`);
    if (/does not exist/.test(message)) console.error('Hint: run npm run db:migrate first.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

/** Drizzle wraps driver errors; include the cause's message (never the connection string). */
function describe(error: Error): string {
  const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
  return `${error.message.split('\n')[0]}${cause}`;
}

await main();
