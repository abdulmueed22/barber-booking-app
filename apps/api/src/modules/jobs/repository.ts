import { sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';

/** At most this many bookings are claimed per window per run. */
export const CLAIM_LIMIT = 200;

export type ReminderWindow = '24h' | '1h';

/**
 * Claim, then send (spec 8.4 rule 3): stamps the due bookings and returns their ids in one statement.
 * `FOR UPDATE SKIP LOCKED` plus the outer `IS NULL` guard mean two overlapping runs never claim the same row.
 * Times come from the injected clock, not the database's, so tests can pin them.
 */
export async function claimDueReminders(
  db: DbOrTx,
  window: ReminderWindow,
  now: Date,
): Promise<string[]> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const result =
    window === '24h'
      ? await db.execute<{ id: string }>(sql`
          UPDATE bookings SET reminder24h_sent_at = ${at}
          WHERE id IN (
            SELECT b.id FROM bookings b
            JOIN users u ON u.id = b.customer_id
            WHERE b.status = 'confirmed'
              AND b.customer_id IS NOT NULL
              AND u.is_active
              AND b.reminder24h_sent_at IS NULL
              AND b.starts_at > ${at} + interval '1 hour'
              AND b.starts_at <= ${at} + interval '24 hours'
              AND b.created_at <= b.starts_at - interval '24 hours'
            ORDER BY b.starts_at
            LIMIT ${CLAIM_LIMIT}
            FOR UPDATE OF b SKIP LOCKED
          )
          AND reminder24h_sent_at IS NULL
          RETURNING id`)
      : await db.execute<{ id: string }>(sql`
          UPDATE bookings SET reminder1h_sent_at = ${at}
          WHERE id IN (
            SELECT b.id FROM bookings b
            JOIN users u ON u.id = b.customer_id
            WHERE b.status = 'confirmed'
              AND b.customer_id IS NOT NULL
              AND u.is_active
              AND b.reminder1h_sent_at IS NULL
              AND b.starts_at > ${at}
              AND b.starts_at <= ${at} + interval '1 hour'
              AND b.created_at <= b.starts_at - interval '1 hour'
            ORDER BY b.starts_at
            LIMIT ${CLAIM_LIMIT}
            FOR UPDATE OF b SKIP LOCKED
          )
          AND reminder1h_sent_at IS NULL
          RETURNING id`);
  return result.rows.map((row) => row.id);
}
