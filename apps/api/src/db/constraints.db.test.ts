import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { mapError } from '../middleware/errorHandler';
import { expectPgError, runDbTests, withRollback } from '../test/db';
import { db, pool, type DbTx } from './client';
import { bookings, reviews, services, shopHours, shops, staff, users } from './schema';

type Fixture = {
  customerId: string;
  shopId: string;
  staffId: string;
  otherStaffId: string;
  serviceId: string;
};

/** A barber with a shop, two staff members and a service, plus one customer. */
async function createFixture(tx: DbTx): Promise<Fixture> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const [barber] = await tx
    .insert(users)
    .values({
      name: 'Test Barber',
      email: `barber-${suffix}@test.local`,
      passwordHash: 'x',
      role: 'barber',
    })
    .returning({ id: users.id });
  const [customer] = await tx
    .insert(users)
    .values({ name: 'Test Customer', email: `customer-${suffix}@test.local`, passwordHash: 'x' })
    .returning({ id: users.id });
  const [shop] = await tx
    .insert(shops)
    .values({ ownerId: barber!.id, name: 'Test Shop', slug: `test-shop-${suffix}` })
    .returning({ id: shops.id });
  const [first, second] = await tx
    .insert(staff)
    .values([
      { shopId: shop!.id, userId: barber!.id, name: 'Owner' },
      { shopId: shop!.id, name: 'Second barber' },
    ])
    .returning({ id: staff.id });
  const [service] = await tx
    .insert(services)
    .values({ shopId: shop!.id, name: 'Haircut', durationMin: 30, price: 800 })
    .returning({ id: services.id });
  return {
    customerId: customer!.id,
    shopId: shop!.id,
    staffId: first!.id,
    otherStaffId: second!.id,
    serviceId: service!.id,
  };
}

const at = (hhmm: string) => new Date(`2030-01-15T${hhmm}:00Z`);

function booking(
  f: Fixture,
  start: string,
  end: string,
  overrides: Partial<typeof bookings.$inferInsert> = {},
): typeof bookings.$inferInsert {
  return {
    customerId: f.customerId,
    shopId: f.shopId,
    staffId: f.staffId,
    startsAt: at(start),
    endsAt: at(end),
    status: 'confirmed',
    totalPrice: 800,
    ...overrides,
  };
}

const SLOT_TAKEN = { code: '23P01', constraint: 'no_staff_overlap' };

describe.skipIf(!runDbTests)('database constraints (real database)', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('rejects two overlapping confirmed bookings for the same staff with 23P01', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      const error = await expectPgError(tx, (sp) =>
        sp.insert(bookings).values(booking(f, '10:15', '10:45')),
      );
      expect(error).toEqual(SLOT_TAKEN);
    });
  });

  it('rejects a pending booking overlapping a confirmed one with 23P01', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '11:00'));
      const error = await expectPgError(tx, (sp) =>
        sp.insert(bookings).values(booking(f, '10:30', '10:45', { status: 'pending' })),
      );
      expect(error).toEqual(SLOT_TAKEN);
    });
  });

  it('allows back-to-back bookings that touch at the boundary', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      await tx.insert(bookings).values(booking(f, '10:30', '11:00'));
      const rows = await tx.select().from(bookings).where(eq(bookings.staffId, f.staffId));
      expect(rows).toHaveLength(2);
    });
  });

  it('allows an overlap when the existing booking is cancelled', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '10:30', { status: 'cancelled' }));
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      const rows = await tx.select().from(bookings).where(eq(bookings.staffId, f.staffId));
      expect(rows).toHaveLength(2);
    });
  });

  it('allows overlapping bookings for different staff', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      await tx.insert(bookings).values(booking(f, '10:00', '10:30', { staffId: f.otherStaffId }));
      const rows = await tx.select().from(bookings).where(eq(bookings.shopId, f.shopId));
      expect(rows).toHaveLength(2);
    });
  });

  it('rejects updating a cancelled booking back to confirmed when its slot is taken', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      const [cancelled] = await tx
        .insert(bookings)
        .values(booking(f, '10:00', '10:30', { status: 'cancelled' }))
        .returning({ id: bookings.id });
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      const error = await expectPgError(tx, (sp) =>
        sp.update(bookings).set({ status: 'confirmed' }).where(eq(bookings.id, cancelled!.id)),
      );
      expect(error).toEqual(SLOT_TAKEN);
    });
  });

  it('rejects a booking whose ends_at is not after starts_at (valid_range, 23514)', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      const equal = await expectPgError(tx, (sp) =>
        sp.insert(bookings).values(booking(f, '10:00', '10:00')),
      );
      const reversed = await expectPgError(tx, (sp) =>
        sp.insert(bookings).values(booking(f, '11:00', '10:00')),
      );
      expect(equal).toEqual({ code: '23514', constraint: 'valid_range' });
      expect(reversed).toEqual({ code: '23514', constraint: 'valid_range' });
    });
  });

  it('rejects a second review for the same booking (one_review_per_booking, 23505)', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      const [done] = await tx
        .insert(bookings)
        .values(booking(f, '09:00', '09:30', { status: 'completed' }))
        .returning({ id: bookings.id });
      const review = {
        bookingId: done!.id,
        customerId: f.customerId,
        shopId: f.shopId,
        rating: 5,
      };
      await tx.insert(reviews).values(review);
      const error = await expectPgError(tx, (sp) => sp.insert(reviews).values(review));
      expect(error).toEqual({ code: '23505', constraint: 'one_review_per_booking' });
    });
  });

  it('rejects ratings 0 and 6 (rating_range, 23514)', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      const [done] = await tx
        .insert(bookings)
        .values(booking(f, '09:00', '09:30', { status: 'completed' }))
        .returning({ id: bookings.id });
      for (const rating of [0, 6]) {
        const error = await expectPgError(tx, (sp) =>
          sp
            .insert(reviews)
            .values({ bookingId: done!.id, customerId: f.customerId, shopId: f.shopId, rating }),
        );
        expect(error).toEqual({ code: '23514', constraint: 'rating_range' });
      }
    });
  });

  it('rejects a closing time before the opening time on an open day (23514)', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      const error = await expectPgError(tx, (sp) =>
        sp
          .insert(shopHours)
          .values({ shopId: f.shopId, weekday: 1, opensAt: '18:00', closesAt: '09:00' }),
      );
      expect(error).toEqual({ code: '23514', constraint: 'shop_hours_open_range' });
      // A closed day needs no times.
      await tx.insert(shopHours).values({ shopId: f.shopId, weekday: 0, isClosed: true });
    });
  });

  it('creates the HNSW cosine index on document_chunks.embedding', async () => {
    const result = await db.execute<{ indexdef: string }>(sql`
      select indexdef from pg_indexes
      where tablename = 'document_chunks' and indexname = 'document_chunks_embedding_hnsw_idx'`);
    expect(result.rows[0]?.indexdef).toMatch(/USING hnsw .*vector_cosine_ops/);
  });

  it('creates the trigram index on shops.name', async () => {
    const result = await db.execute<{ indexdef: string }>(sql`
      select indexdef from pg_indexes
      where tablename = 'shops' and indexname = 'shops_name_trgm_idx'`);
    expect(result.rows[0]?.indexdef).toMatch(/USING gin .*gin_trgm_ops/);
  });

  it('mapError turns a real 23P01 from Postgres into 409 SLOT_TAKEN', async () => {
    await withRollback(async (tx) => {
      const f = await createFixture(tx);
      await tx.insert(bookings).values(booking(f, '10:00', '10:30'));
      let caught: unknown;
      try {
        await tx.transaction(async (sp) => {
          await sp.insert(bookings).values(booking(f, '10:00', '10:30'));
        });
      } catch (error) {
        caught = error;
      }
      expect(mapError(caught)).toMatchObject({ status: 409, code: 'SLOT_TAKEN' });
    });
  });
});
