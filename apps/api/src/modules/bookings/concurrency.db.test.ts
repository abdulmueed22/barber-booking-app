import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BookingDetail } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { and, eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings, staff, staffServices } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';

/**
 * FR-BOOK-03 / NFR-16 / BUILDPLAN 5.3: two customers booking the same slot at once get exactly one 201
 * and one 409. Must run in CI (RUN_DB_TESTS=1) — never gate it behind PERF.
 */
const PREFIX = 'test+concurrency-';
const CITY = `Racetown ${randomUUID().slice(0, 8)}`;
const TZ = 'Asia/Karachi';
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const at = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TZ).toISOString();

const app = () => testApp({ now: () => NOW });

let solo: PublicShopFixture;
let duo: PublicShopFixture;
let duoSecondStaff: string;

describe.skipIf(!runDbTests)('booking concurrency (real database)', () => {
  beforeAll(async () => {
    solo = await createPublicShop(PREFIX, { name: 'Race Solo', city: CITY });
    duo = await createPublicShop(PREFIX, { name: 'Race Duo', city: CITY });
    const [second] = await db
      .insert(staff)
      .values({ shopId: duo.shop.id, name: 'Duo Second' })
      .returning({ id: staff.id });
    duoSecondStaff = second!.id;
    await db
      .insert(staffServices)
      .values({ staffId: duoSecondStaff, serviceId: duo.serviceIds[0]! });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('two parallel bookings of the same staff and slot: exactly one 201 and one 409 SLOT_TAKEN', async () => {
    const times = ['10:00', '11:00', '12:00', '13:00', '14:00'];
    for (const time of times) {
      const [a, b] = await Promise.all([
        createTestUser(PREFIX, 'customer', 'Racer A'),
        createTestUser(PREFIX, 'customer', 'Racer B'),
      ]);
      const payload = {
        shopId: solo.shop.id,
        serviceIds: [solo.serviceIds[0]!],
        staffId: solo.ownerStaffId,
        startsAt: at('2030-01-07', time),
      };
      const results = await Promise.all([
        request(app()).post('/api/v1/bookings').set('Cookie', a.cookie).send(payload),
        request(app()).post('/api/v1/bookings').set('Cookie', b.cookie).send(payload),
      ]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses, time).toEqual([201, 409]);
      const loser = results.find((r) => r.status === 409)!;
      expect((loser.body as ApiErrorBody).error.code).toBe('SLOT_TAKEN');
    }
  });

  it('any staff with two free staff: both parallel requests get 201 on different staff', async () => {
    const [a, b] = await Promise.all([
      createTestUser(PREFIX, 'customer', 'Racer C'),
      createTestUser(PREFIX, 'customer', 'Racer D'),
    ]);
    const payload = {
      shopId: duo.shop.id,
      serviceIds: [duo.serviceIds[0]!],
      startsAt: at('2030-01-07', '15:00'),
    };
    const results = await Promise.all([
      request(app()).post('/api/v1/bookings').set('Cookie', a.cookie).send(payload),
      request(app()).post('/api/v1/bookings').set('Cookie', b.cookie).send(payload),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    const staffIds = results.map((r) => (r.body as BookingDetail).staff.id).sort();
    expect(staffIds).toEqual([duo.ownerStaffId, duoSecondStaff].sort());
  });

  it('database holds one active booking per staff for that range', async () => {
    const rows = await db
      .select({ staffId: bookings.staffId, startsAt: bookings.startsAt })
      .from(bookings)
      .where(
        and(
          inArray(bookings.shopId, [solo.shop.id, duo.shop.id]),
          inArray(bookings.status, ['pending', 'confirmed']),
        ),
      );
    const keys = rows.map((r) => `${r.staffId}@${r.startsAt.toISOString()}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rows.filter((r) => r.staffId === solo.ownerStaffId)).toHaveLength(5);
    expect(
      (await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.shopId, duo.shop.id)))
        .length,
    ).toBe(2);
  });
});
