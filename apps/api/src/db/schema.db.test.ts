import {
  BOOKING_ACTORS,
  BOOKING_STATUSES,
  CHAT_ROLES,
  CHUNK_SOURCE_TYPES,
  KB_DOCUMENT_STATUSES,
  SHOP_STATUSES,
  USER_ROLES,
} from '@barber/shared';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { expectPgError, runDbTests, withRollback } from '../test/db';
import { db, pool } from './client';
import { users } from './schema';

const EXPECTED_TABLES = [
  'admin_logs',
  'booking_services',
  'bookings',
  'categories',
  'chat_messages',
  'cities',
  'document_chunks',
  'email_verification_tokens',
  'favourites',
  'kb_documents',
  'notifications',
  'password_reset_tokens',
  'refresh_tokens',
  'review_reports',
  'reviews',
  'services',
  'shop_hours',
  'shop_photos',
  'shops',
  'staff',
  'staff_services',
  'time_off',
  'users',
];

const EXPECTED_ENUMS: Record<string, readonly string[]> = {
  user_role: USER_ROLES,
  shop_status: SHOP_STATUSES,
  booking_status: BOOKING_STATUSES,
  booking_actor: BOOKING_ACTORS,
  kb_document_status: KB_DOCUMENT_STATUSES,
  chunk_source_type: CHUNK_SOURCE_TYPES,
  chat_role: CHAT_ROLES,
};

describe.skipIf(!runDbTests)('database schema (real database)', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('creates all 23 application tables', async () => {
    const result = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
      order by table_name`);
    expect(result.rows.map((row) => row.table_name)).toEqual(EXPECTED_TABLES);
  });

  it('creates the enums with the expected values', async () => {
    const result = await db.execute<{ name: string; value: string }>(sql`
      select t.typname as name, e.enumlabel as value
      from pg_type t join pg_enum e on e.enumtypid = t.oid
      join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public'
      order by t.typname, e.enumsortorder`);
    const actual: Record<string, string[]> = {};
    for (const row of result.rows) (actual[row.name] ??= []).push(row.value);
    expect(actual).toEqual(Object.fromEntries(Object.entries(EXPECTED_ENUMS)));
  });

  it('rejects a second user whose email differs only by case', async () => {
    await withRollback(async (tx) => {
      await tx.insert(users).values({ name: 'Ali', email: 'ali@example.com', passwordHash: 'x' });
      const error = await expectPgError(tx, (sp) =>
        sp.insert(users).values({ name: 'Ali 2', email: 'ALI@example.com', passwordHash: 'x' }),
      );
      expect(error).toEqual({ code: '23505', constraint: 'users_email_unique' });
    });
  });

  it('document_chunks.embedding is vector(768)', async () => {
    const result = await db.execute<{ type: string }>(sql`
      select format_type(a.atttypid, a.atttypmod) as type
      from pg_attribute a
      where a.attrelid = 'public.document_chunks'::regclass and a.attname = 'embedding'`);
    expect(result.rows[0]?.type).toBe('vector(768)');
  });
});
