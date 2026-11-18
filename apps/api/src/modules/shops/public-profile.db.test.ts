import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, Paginated, PublicReview, PublicShop } from '@barber/shared';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import {
  bookings,
  reviews,
  services,
  shopHours,
  shopPhotos,
  shops,
  staff,
  staffServices,
  timeOff,
  users,
} from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+pubprofile-';
const CITY = `Profileton ${randomUUID().slice(0, 8)}`;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const getShop = (slug: string, cookie?: string) => {
  const req = request(testApp()).get(`/api/v1/shops/${slug}`);
  return cookie ? req.set('Cookie', cookie) : req;
};
const getReviews = (id: string, query: Record<string, number> = {}) =>
  request(testApp()).get(`/api/v1/shops/${id}/reviews`).query(query);
const shopOf = (res: { body: unknown }) => res.body as PublicShop;
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

let main: PublicShopFixture;
let customerA: TestUser;
let customerB: TestUser;
let admin: TestUser;
let secondStaffId = '';
const createdShopIds: string[] = [];

async function addReview(
  customer: TestUser,
  rating: number,
  createdAt: Date,
  extra: Partial<typeof reviews.$inferInsert> = {},
) {
  const [booking] = await db
    .insert(bookings)
    .values({
      customerId: customer.id,
      shopId: main.shop.id,
      staffId: main.ownerStaffId,
      startsAt: new Date(createdAt.getTime() - 2 * HOUR),
      endsAt: new Date(createdAt.getTime() - HOUR),
      status: 'completed',
      totalPrice: 800,
    })
    .returning({ id: bookings.id });
  await db.insert(reviews).values({
    bookingId: booking!.id,
    customerId: customer.id,
    shopId: main.shop.id,
    rating,
    createdAt,
    ...extra,
  });
}

describe.skipIf(!runDbTests)('public shop profile (real database)', () => {
  beforeAll(async () => {
    main = await createPublicShop(PREFIX, {
      name: 'Profile Test Barbers',
      city: CITY,
      avgRating: 4.5,
      reviewCount: 3,
      services: [
        { name: 'Haircut', price: 900 },
        { name: 'Retired cut', price: 500, isActive: false },
        { name: 'Nobody does this', price: 300, staffed: false },
      ],
    });
    createdShopIds.push(main.shop.id);
    const [second, inactive] = await db
      .insert(staff)
      .values([
        { shopId: main.shop.id, name: 'Aaron Second' },
        { shopId: main.shop.id, name: 'Inactive Ian', isActive: false },
      ])
      .returning({ id: staff.id });
    secondStaffId = second!.id;
    await db.insert(staffServices).values([
      { staffId: secondStaffId, serviceId: main.serviceIds[0]! },
      { staffId: inactive!.id, serviceId: main.serviceIds[0]! },
    ]);
    await db.insert(shopPhotos).values([
      {
        shopId: main.shop.id,
        url: 'https://res.cloudinary.com/x/b.jpg',
        publicId: 'pid-b',
        sortOrder: 2,
      },
      {
        shopId: main.shop.id,
        url: 'https://res.cloudinary.com/x/a.jpg',
        publicId: 'pid-a',
        sortOrder: 1,
      },
      {
        shopId: main.shop.id,
        url: 'https://res.cloudinary.com/x/hidden.jpg',
        publicId: 'pid-h',
        sortOrder: 0,
        isHidden: true,
      },
    ]);
    const now = Date.now();
    await db.insert(timeOff).values([
      // Shop-wide, within 14 days: listed.
      {
        shopId: main.shop.id,
        startsAt: new Date(now + 2 * DAY),
        endsAt: new Date(now + 2 * DAY + 4 * HOUR),
        reason: 'Eid',
      },
      // Shop-wide, already over: not listed.
      { shopId: main.shop.id, startsAt: new Date(now - 3 * DAY), endsAt: new Date(now - 2 * DAY) },
      // Shop-wide, beyond 14 days: not listed.
      {
        shopId: main.shop.id,
        startsAt: new Date(now + 20 * DAY),
        endsAt: new Date(now + 21 * DAY),
      },
      // Staff time off: never public.
      {
        shopId: main.shop.id,
        staffId: secondStaffId,
        startsAt: new Date(now + DAY),
        endsAt: new Date(now + DAY + HOUR),
        reason: 'Dentist',
      },
    ]);

    customerA = await createTestUser(PREFIX, 'customer', 'Ali Hassan');
    customerB = await createTestUser(PREFIX, 'customer', 'Sara');
    admin = await createTestUser(PREFIX, 'admin', 'Test Admin');
    await addReview(customerA, 5, new Date(now - 3 * DAY), {
      comment: 'Great fade',
      barberReply: 'Thanks!',
      barberRepliedAt: new Date(now - 2 * DAY),
    });
    await addReview(customerB, 4, new Date(now - DAY), { comment: 'Good' });
    await addReview(customerA, 1, new Date(now - 2 * DAY), { comment: 'Spam', isHidden: true });
  });

  afterAll(async () => {
    if (createdShopIds.length > 0) {
      await db.delete(reviews).where(inArray(reviews.shopId, createdShopIds));
    }
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('returns approved shop with hours photos services and staff', async () => {
    const res = await getShop(main.shop.slug);
    expect(res.status).toBe(200);
    const shop = shopOf(res);
    expect(shop).toMatchObject({
      id: main.shop.id,
      slug: main.shop.slug,
      name: 'Profile Test Barbers',
      city: CITY,
      avgRating: 4.5,
      reviewCount: 3,
      timezone: 'Asia/Karachi',
      bookingRules: { minNoticeMin: 60, maxDaysAhead: 30, autoConfirm: false },
    });
    expect(shop).not.toHaveProperty('minNoticeMin');
    expect(shop.hours).toHaveLength(7);
    expect(shop.hours.map((h) => h.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(typeof shop.isOpenNow).toBe('boolean');
    expect(res.headers['cache-control']).toBe('public, max-age=60');
  });

  it('hidden photos are left out', async () => {
    const shop = shopOf(await getShop(main.shop.slug));
    expect(shop.photos.map((p) => p.url)).toEqual([
      'https://res.cloudinary.com/x/a.jpg',
      'https://res.cloudinary.com/x/b.jpg',
    ]);
  });

  it('inactive and unstaffed services are left out', async () => {
    const shop = shopOf(await getShop(main.shop.slug));
    expect(shop.services.map((s) => s.name)).toEqual(['Haircut']);
    expect(shop.services[0]).toMatchObject({ price: 900, durationMin: 30 });
    expect(shop.services[0]!.staffIds.sort()).toEqual([main.ownerStaffId, secondStaffId].sort());
  });

  it('inactive staff are left out and owner is first', async () => {
    const shop = shopOf(await getShop(main.shop.slug));
    expect(shop.staff.map((s) => s.id)).toEqual([main.ownerStaffId, secondStaffId]);
    expect(shop.staff[1]!.serviceIds).toEqual([main.serviceIds[0]]);
  });

  it('closures list only shop time off in the next 14 days', async () => {
    const shop = shopOf(await getShop(main.shop.slug));
    expect(shop.closures).toHaveLength(1);
    expect(shop.closures[0]!.reason).toBe('Eid');
  });

  it('is open now uses shop time zone', async () => {
    // Open every day 00:00–23:59 in Karachi: open whatever the server's time zone.
    await db
      .update(shopHours)
      .set({ isClosed: false, opensAt: '00:00', closesAt: '23:59' })
      .where(eq(shopHours.shopId, main.shop.id));
    expect(shopOf(await getShop(main.shop.slug)).isOpenNow).toBe(true);
    await db
      .update(shopHours)
      .set({ isClosed: true, opensAt: null, closesAt: null })
      .where(eq(shopHours.shopId, main.shop.id));
    expect(shopOf(await getShop(main.shop.slug)).isOpenNow).toBe(false);
  });

  it('never returns public ids owner id or staff time off', async () => {
    const text = JSON.stringify((await getShop(main.shop.slug)).body);
    for (const key of ['pid-', 'PublicId', 'ownerId', 'Dentist', 'rejectReason', 'indexedAt']) {
      expect(text).not.toContain(key);
    }
  });

  it('same body for every role', async () => {
    const guest = await getShop(main.shop.slug);
    for (const user of [customerA, admin, main.user]) {
      const res = await getShop(main.shop.slug, user.cookie);
      // isOpenNow is time-based; everything else must match.
      expect({ ...res.body, isOpenNow: null }).toEqual({ ...guest.body, isOpenNow: null });
    }
  });

  it('404 for pending shop', async () => {
    const pending = await createPublicShop(PREFIX, {
      name: 'Pending Profile',
      city: CITY,
      status: 'pending',
    });
    createdShopIds.push(pending.shop.id);
    const res = await getShop(pending.shop.slug);
    expect(res.status).toBe(404);
    expect(errorOf(res)).toEqual({ code: 'NOT_FOUND', message: 'Shop not found' });
  });

  it('404 for rejected and suspended', async () => {
    for (const status of ['rejected', 'suspended'] as const) {
      const fixture = await createPublicShop(PREFIX, {
        name: `${status} Profile`,
        city: CITY,
        status,
      });
      createdShopIds.push(fixture.shop.id);
      expect((await getShop(fixture.shop.slug)).status).toBe(404);
    }
  });

  it('404 for deactivated owner', async () => {
    const fixture = await createPublicShop(PREFIX, { name: 'Gone Owner Profile', city: CITY });
    createdShopIds.push(fixture.shop.id);
    await db.update(users).set({ isActive: false }).where(eq(users.id, fixture.user.id));
    expect((await getShop(fixture.shop.slug)).status).toBe(404);
  });

  it('404 for unknown slug', async () => {
    const res = await getShop(`no-such-shop-${randomUUID().slice(0, 8)}`);
    expect(res.status).toBe(404);
    expect(errorOf(res).message).toBe('Shop not found');
  });

  it('404 for malformed slug', async () => {
    expect((await getShop('Bad_Slug')).status).toBe(404);
    expect((await getShop(main.shop.slug.toUpperCase())).status).toBe(404);
  });

  it('reviews are newest first and skip hidden', async () => {
    const res = await getReviews(main.shop.id);
    expect(res.status).toBe(200);
    const body = res.body as Paginated<PublicReview>;
    expect(body.data.map((r) => r.comment)).toEqual(['Good', 'Great fade']);
    expect(body.data[1]).toMatchObject({ rating: 5, barberReply: 'Thanks!' });
    expect(body.data[1]!.barberRepliedAt).toMatch(/Z$/);
  });

  it('reviews author name is shortened', async () => {
    const body = (await getReviews(main.shop.id)).body as Paginated<PublicReview>;
    expect(body.data.map((r) => r.authorName)).toEqual(['Sara', 'Ali H.']);
    const text = JSON.stringify(body);
    expect(text).not.toContain('Hassan');
    expect(text).not.toContain(customerA.id);
    expect(text).not.toContain('@example.com');
  });

  it('reviews paginate with meta', async () => {
    const body = (await getReviews(main.shop.id, { limit: 1, page: 2 }))
      .body as Paginated<PublicReview>;
    expect(body.meta).toEqual({ page: 2, limit: 1, total: 2 });
    expect(body.data.map((r) => r.comment)).toEqual(['Great fade']);
    const defaults = (await getReviews(main.shop.id)).body as Paginated<PublicReview>;
    expect(defaults.meta.limit).toBe(10);
  });

  it('reviews 400 for bad page', async () => {
    expect((await getReviews(main.shop.id, { page: 0 })).status).toBe(400);
  });

  it('reviews 404 for non public shop', async () => {
    await db.update(shops).set({ status: 'suspended' }).where(eq(shops.id, main.shop.id));
    const res = await getReviews(main.shop.id);
    await db.update(shops).set({ status: 'approved' }).where(eq(shops.id, main.shop.id));
    expect(res.status).toBe(404);
  });

  it('reviews 404 for malformed id', async () => {
    expect((await request(testApp()).get('/api/v1/shops/not-a-uuid/reviews')).status).toBe(404);
  });

  it('a shop with no services photos or reviews returns empty arrays', async () => {
    const empty = await createPublicShop(PREFIX, {
      name: 'Bare Profile',
      city: CITY,
      services: [],
    });
    createdShopIds.push(empty.shop.id);
    const shop = shopOf(await getShop(empty.shop.slug));
    expect(shop.services).toEqual([]);
    expect(shop.photos).toEqual([]);
    expect(shop.staff).toHaveLength(1);
    expect(shop.staff[0]!.serviceIds).toEqual([]);
    const body = (await getReviews(empty.shop.id)).body as Paginated<PublicReview>;
    expect(body).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0 } });
    await db.delete(services).where(eq(services.shopId, empty.shop.id));
  });
});
