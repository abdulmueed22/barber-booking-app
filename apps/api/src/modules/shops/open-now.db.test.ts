import { randomUUID } from 'node:crypto';
import { OPEN_STATUS_CASES } from '@barber/shared/open-status-cases';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { shopHours, timeOff } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, type PublicShopFixture } from '../../test/shops';
import { deleteTestUsers } from '../../test/users';
import { searchShops } from './public-repository';

const PREFIX = 'test+opennow-';
const CITY = `Opentown ${randomUUID().slice(0, 8)}`;

let fixture: PublicShopFixture;

async function applyCase(c: (typeof OPEN_STATUS_CASES)[number]) {
  const shopId = fixture.shop.id;
  for (const h of c.hours) {
    await db
      .update(shopHours)
      .set({ isClosed: h.isClosed, opensAt: h.opensAt, closesAt: h.closesAt })
      .where(and(eq(shopHours.shopId, shopId), eq(shopHours.weekday, h.weekday)));
  }
  await db.delete(timeOff).where(eq(timeOff.shopId, shopId));
  const rows = [
    ...c.closures.map((r) => ({ ...r, staffId: null })),
    ...c.staffClosures.map((r) => ({ ...r, staffId: fixture.ownerStaffId })),
  ];
  if (rows.length > 0) {
    await db.insert(timeOff).values(
      rows.map((r) => ({
        shopId,
        staffId: r.staffId,
        startsAt: new Date(r.startsAt),
        endsAt: new Date(r.endsAt),
        reason: r.reason,
      })),
    );
  }
}

const query = { city: CITY, page: 1, limit: 12 };

describe.skipIf(!runDbTests)('open now in SQL (real database)', () => {
  beforeAll(async () => {
    fixture = await createPublicShop(PREFIX, { name: 'Clock Test Shop', city: CITY });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  for (const c of OPEN_STATUS_CASES) {
    it(`sql open now matches the TypeScript case: ${c.name}`, async () => {
      await applyCase(c);
      const now = new Date(c.now);
      const all = await searchShops(db, query, now);
      expect(all.data[0]?.isOpenNow).toBe(c.expected.isOpen);
      const openOnly = await searchShops(db, { ...query, openNow: true }, now);
      expect(openOnly.total).toBe(c.expected.isOpen ? 1 : 0);
    });
  }
});
