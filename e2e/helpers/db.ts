import { existsSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

// The suite reads the same root .env as the apps. Real env vars win (loadEnvFile does not overwrite).
const envFile = path.resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

function assertTestDb(url: string) {
  const allowed = process.env.NODE_ENV === 'test' || process.env.E2E_ALLOW_DB === '1';
  if (!allowed) {
    throw new Error(
      'e2e DB helper refused: set E2E_ALLOW_DB=1 (or NODE_ENV=test) to let tests edit the DB',
    );
  }
  if (/prod/i.test(url))
    throw new Error('e2e DB helper refused: DATABASE_URL looks like production');
}

async function withClient<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  assertTestDb(url);
  const client = new pg.Client({
    connectionString: url.replace(/sslmode=verify-full/, 'sslmode=require'),
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Moves a booking into the past so the barber can mark it completed (ARCHITECTURE §8: only after start).
 * 400 days back plus a random minute offset keeps it clear of the seed's past bookings (no_staff_overlap).
 */
export async function moveBookingToPast(bookingId: string) {
  const offsetMin = Math.floor(Math.random() * 600);
  await withClient(async (client) => {
    const res = await client.query(
      `update bookings
          set starts_at = starts_at - interval '400 days' - make_interval(mins => $2::int),
              ends_at   = ends_at   - interval '400 days' - make_interval(mins => $2::int)
        where id = $1`,
      [bookingId, offsetMin],
    );
    if (res.rowCount !== 1) throw new Error(`booking ${bookingId} not found`);
  });
}

/** Resets one shop back to `pending` so the admin approval test can be re-run. */
export async function setShopStatus(slug: string, status: 'pending' | 'approved') {
  await withClient((client) =>
    client.query(`update shops set status = $2 where slug = $1`, [slug, status]),
  );
}

/** Marks an account's email as verified (the real link is only logged by EMAIL_PROVIDER=console). */
export async function markEmailVerified(email: string) {
  await withClient((client) =>
    client.query(`update users set email_verified = true where email = $1`, [email.toLowerCase()]),
  );
}
