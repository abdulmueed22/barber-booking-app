import { randomUUID } from 'node:crypto';
import type { UserRole } from '@barber/shared';
import { and, eq, inArray, like, or } from 'drizzle-orm';
import { db } from '../db/client';
import { adminLogs, bookings, documentChunks, reviews, shops, users } from '../db/schema';
import { signAccessToken } from '../lib/tokens';

/**
 * Test users inserted straight into the database, with an access cookie signed for them.
 * Faster than registering through the API. The password hash is a placeholder, so they cannot log in.
 */
export type TestUser = { id: string; email: string; name: string; role: UserRole; cookie: string };

export function cookieFor(user: { id: string; role: UserRole }): string {
  return `access_token=${signAccessToken(user)}`;
}

export async function createTestUser(
  prefix: string,
  role: UserRole,
  name = 'Test Barber',
  /** Test users are verified by default, like seeded ones (spec 2.6); pass false for the new cases. */
  { emailVerified = true }: { emailVerified?: boolean } = {},
): Promise<TestUser> {
  const email = `${prefix}${randomUUID()}@example.com`;
  const [row] = await db
    .insert(users)
    .values({
      name,
      email,
      phone: '03001234567',
      passwordHash: 'not-a-real-hash',
      role,
      emailVerified,
    })
    .returning({ id: users.id });
  if (!row) throw new Error('createTestUser returned no row');
  return { id: row.id, email, name, role, cookie: cookieFor({ id: row.id, role }) };
}

/**
 * Deletes the users with this email prefix, their shops (cascading shop data), those shops' bookings, and the
 * reviews that point at any of them (reviews restrict deletes of bookings, shops and users).
 */
export async function deleteTestUsers(prefix: string): Promise<void> {
  const owners = await db
    .select({ id: users.id })
    .from(users)
    .where(like(users.email, `${prefix}%`));
  const ownerIds = owners.map((o) => o.id);
  if (ownerIds.length === 0) return;
  const shopRows = await db
    .select({ id: shops.id })
    .from(shops)
    .where(inArray(shops.ownerId, ownerIds));
  const shopIds = shopRows.map((s) => s.id);
  await db
    .delete(reviews)
    .where(
      or(
        inArray(reviews.customerId, ownerIds),
        shopIds.length > 0 ? inArray(reviews.shopId, shopIds) : undefined,
      ),
    );
  await db.delete(bookings).where(inArray(bookings.customerId, ownerIds));
  if (shopIds.length > 0) {
    await db.delete(bookings).where(inArray(bookings.shopId, shopIds));
    await db.delete(shops).where(inArray(shops.id, shopIds));
    // Chatbot chunks point at shops without a foreign key (Phase 10).
    await db
      .delete(documentChunks)
      .where(and(eq(documentChunks.sourceType, 'shop'), inArray(documentChunks.sourceId, shopIds)));
  }
  // Admin log rows restrict deleting their admin (Phase 9).
  await db.delete(adminLogs).where(inArray(adminLogs.adminId, ownerIds));
  await db.delete(users).where(inArray(users.id, ownerIds));
}
