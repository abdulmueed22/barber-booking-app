import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, CityOption, ShopCard, ShopSearchResponse } from '@barber/shared';
import { eq, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { categories, cities, services, shops, staff, users } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+pubsearch-';
const CATEGORY_SLUG = 'test-pubsearch-';
const suffix = randomUUID().slice(0, 8);
/** Every shop of this file lives in one made-up city, so seed shops never mix in. */
const CITY = `Testabad ${suffix}`;

const search = (query: Record<string, string | number | boolean>, cookie?: string) => {
  const req = request(testApp())
    .get('/api/v1/shops')
    .query({ city: CITY, ...query });
  return cookie ? req.set('Cookie', cookie) : req;
};
const bodyOf = (res: { body: unknown }) => res.body as ShopSearchResponse;
const names = (res: { body: unknown }) => bodyOf(res).data.map((c) => c.name);

let haircut = '';
let haircutSlug = '';
let beard = '';
let beardSlug = '';
let customer: TestUser;
let admin: TestUser;
let otherBarber: TestUser;

describe.skipIf(!runDbTests)('GET /shops search (real database)', () => {
  beforeAll(async () => {
    haircutSlug = `${CATEGORY_SLUG}hair-${suffix}`;
    beardSlug = `${CATEGORY_SLUG}beard-${suffix}`;
    const rows = await db
      .insert(categories)
      .values([
        { name: `Hair ${suffix}`, slug: haircutSlug, sortOrder: 1 },
        { name: `Beard ${suffix}`, slug: beardSlug, sortOrder: 2 },
      ])
      .returning({ id: categories.id, slug: categories.slug });
    haircut = rows.find((r) => r.slug === haircutSlug)!.id;
    beard = rows.find((r) => r.slug === beardSlug)!.id;

    const shopsToCreate = [
      {
        name: 'Fade Studio Test',
        area: 'Gulberg',
        avgRating: 4.8,
        reviewCount: 20,
        lat: 10.0,
        lng: 10.0,
        services: [
          { price: 1200, categoryId: haircut },
          { price: 600, categoryId: beard },
        ],
      },
      {
        name: 'Royal Cuts Test',
        area: 'Johar Town',
        avgRating: 4.2,
        reviewCount: 5,
        lat: 10.01, // ~1.1 km north
        lng: 10.0,
        services: [{ price: 500, categoryId: haircut }],
      },
      {
        name: 'Beard Bar Test',
        area: 'Model Town',
        avgRating: 4.2,
        reviewCount: 9,
        lat: 10.05, // ~5.5 km north
        lng: 10.0,
        services: [
          { price: 2000, categoryId: beard },
          // Inactive and unstaffed services never count.
          { price: 100, categoryId: haircut, isActive: false },
          { price: 150, categoryId: haircut, staffed: false },
        ],
      },
      {
        name: 'Empty Chair Test',
        area: null,
        avgRating: 0,
        reviewCount: 0,
        lat: null,
        lng: null,
        services: [],
      },
    ];
    for (const s of shopsToCreate) await createPublicShop(PREFIX, { ...s, city: CITY });
    for (const status of ['pending', 'rejected', 'suspended'] as const) {
      await createPublicShop(PREFIX, { name: `Hidden ${status} Test`, city: CITY, status });
    }
    const inactiveOwner = await createPublicShop(PREFIX, {
      name: 'Disabled Owner Test',
      city: CITY,
    });
    await db.update(users).set({ isActive: false }).where(eq(users.id, inactiveOwner.user.id));

    customer = await createTestUser(PREFIX, 'customer', 'Test Customer');
    admin = await createTestUser(PREFIX, 'admin', 'Test Admin');
    otherBarber = await createTestUser(PREFIX, 'barber');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await db.delete(categories).where(like(categories.slug, `${CATEGORY_SLUG}%`));
    await pool.end();
  });

  it('lists only approved shops', async () => {
    const res = await search({});
    expect(res.status).toBe(200);
    expect(names(res).sort()).toEqual(
      ['Beard Bar Test', 'Empty Chair Test', 'Fade Studio Test', 'Royal Cuts Test'].sort(),
    );
    expect(bodyOf(res).meta).toEqual({ page: 1, limit: 12, total: 4, sort: 'rating' });
  });

  it('pending rejected and suspended never appear', async () => {
    const res = await search({ q: 'Hidden' });
    expect(bodyOf(res).data).toEqual([]);
  });

  it('hides shop of deactivated owner', async () => {
    const res = await search({ q: 'Disabled Owner' });
    expect(bodyOf(res).data).toEqual([]);
  });

  it('q matches name area and city', async () => {
    expect(names(await search({ q: 'royal' }))).toEqual(['Royal Cuts Test']);
    expect(names(await search({ q: 'model town' }))).toEqual(['Beard Bar Test']);
    const byCity = await request(testApp())
      .get('/api/v1/shops')
      .query({ q: `Testabad ${suffix}` });
    expect(bodyOf(byCity).meta.total).toBe(4);
  });

  it('q is case insensitive and escapes percent', async () => {
    expect(names(await search({ q: 'FADE STUDIO' }))).toEqual(['Fade Studio Test']);
    expect(bodyOf(await search({ q: '%%' })).data).toEqual([]);
    expect(bodyOf(await search({ q: '__' })).data).toEqual([]);
  });

  it('typo still matches by trigram', async () => {
    expect(names(await search({ q: 'fade studo' }))).toContain('Fade Studio Test');
  });

  it('defaults to relevance sort with q', async () => {
    const res = await search({ q: 'test' });
    expect(bodyOf(res).meta.sort).toBe('relevance');
  });

  it('city filter is exact and case insensitive', async () => {
    const upper = await request(testApp()).get('/api/v1/shops').query({ city: CITY.toUpperCase() });
    expect(bodyOf(upper).meta.total).toBe(4);
    const partial = await request(testApp()).get('/api/v1/shops').query({ city: 'Testabad' });
    expect(names(partial)).not.toContain('Fade Studio Test');
  });

  it('category filter uses bookable services only', async () => {
    expect(names(await search({ category: haircutSlug })).sort()).toEqual(
      ['Fade Studio Test', 'Royal Cuts Test'].sort(),
    );
    expect(names(await search({ category: beardSlug })).sort()).toEqual(
      ['Beard Bar Test', 'Fade Studio Test'].sort(),
    );
    expect(bodyOf(await search({ category: 'no-such-category' })).data).toEqual([]);
  });

  it('price range is inclusive', async () => {
    expect(names(await search({ minPrice: 500, maxPrice: 600 })).sort()).toEqual(
      ['Fade Studio Test', 'Royal Cuts Test'].sort(),
    );
    expect(names(await search({ minPrice: 2000 }))).toEqual(['Beard Bar Test']);
  });

  it('minPrice and category combine on the same service', async () => {
    // Fade Studio has a 1200 haircut and a 600 beard: 600 haircuts only at Royal Cuts.
    expect(names(await search({ category: haircutSlug, maxPrice: 600 }))).toEqual([
      'Royal Cuts Test',
    ]);
  });

  it('card min price follows the category filter', async () => {
    const all = bodyOf(await search({ q: 'fade studio' })).data[0]!;
    expect(all.minPrice).toBe(600);
    const hair = bodyOf(await search({ q: 'fade studio', category: haircutSlug })).data[0]!;
    expect(hair.minPrice).toBe(1200);
  });

  it('cards list bookable categories in order', async () => {
    const card = bodyOf(await search({ q: 'beard bar' })).data[0]!;
    expect(card.categories).toEqual([`Beard ${suffix}`]);
    const fade = bodyOf(await search({ q: 'fade studio' })).data[0]!;
    expect(fade.categories).toEqual([`Hair ${suffix}`, `Beard ${suffix}`]);
  });

  it('minRating filters', async () => {
    expect(names(await search({ minRating: 4.5 }))).toEqual(['Fade Studio Test']);
    expect(bodyOf(await search({ minRating: 4 })).meta.total).toBe(3);
  });

  it('rating sort with stable tie breakers', async () => {
    // Royal Cuts and Beard Bar tie on 4.2; more reviews first. Rating 0 last.
    expect(names(await search({ sort: 'rating' }))).toEqual([
      'Fade Studio Test',
      'Beard Bar Test',
      'Royal Cuts Test',
      'Empty Chair Test',
    ]);
  });

  it('price_asc puts shops without price last', async () => {
    expect(names(await search({ sort: 'price_asc' }))).toEqual([
      'Royal Cuts Test',
      'Fade Studio Test',
      'Beard Bar Test',
      'Empty Chair Test',
    ]);
    expect(names(await search({ sort: 'price_desc' }))[0]).toBe('Beard Bar Test');
    expect(names(await search({ sort: 'price_desc' })).at(-1)).toBe('Empty Chair Test');
  });

  it('distance sort and radius 2 km', async () => {
    const res = await search({ lat: 10.0, lng: 10.0, radiusKm: 2 });
    expect(bodyOf(res).meta.sort).toBe('distance');
    expect(names(res)).toEqual(['Fade Studio Test', 'Royal Cuts Test']);
    const royal = bodyOf(res).data[1]!;
    expect(royal.distanceKm).toBeGreaterThan(1);
    expect(royal.distanceKm).toBeLessThan(1.2);
    expect(names(await search({ lat: 10.0, lng: 10.0, radiusKm: 10 }))).toEqual([
      'Fade Studio Test',
      'Royal Cuts Test',
      'Beard Bar Test',
    ]);
  });

  it('distance is null without coordinates', async () => {
    for (const card of bodyOf(await search({})).data) expect(card.distanceKm).toBeNull();
  });

  it('radius excludes shops without coordinates', async () => {
    const res = await search({ lat: 10.0, lng: 10.0 });
    expect(names(res)).not.toContain('Empty Chair Test');
  });

  it('pagination meta and no overlap between pages', async () => {
    const first = bodyOf(await search({ sort: 'rating', limit: 2, page: 1 }));
    const second = bodyOf(await search({ sort: 'rating', limit: 2, page: 2 }));
    expect(first.meta).toMatchObject({ page: 1, limit: 2, total: 4 });
    const ids = [...first.data, ...second.data].map((c) => c.id);
    expect(new Set(ids).size).toBe(4);
  });

  it('page beyond last returns empty data with total', async () => {
    const res = bodyOf(await search({ page: 9 }));
    expect(res.data).toEqual([]);
    expect(res.meta.total).toBe(4);
  });

  it('400 for invalid query with field details', async () => {
    const res = await search({ sort: 'distance', minRating: 2 });
    expect(res.status).toBe(400);
    const error = (res.body as ApiErrorBody).error;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(error.details)).toContain('minRating');
  });

  it('same body for guest customer barber and admin', async () => {
    const guest = await search({ sort: 'rating' });
    for (const user of [customer, admin, otherBarber]) {
      const res = await search({ sort: 'rating' }, user.cookie);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(guest.body);
    }
    expect(guest.headers['cache-control']).toBe('public, max-age=60');
  });

  it('never returns phone owner id or public ids', async () => {
    const res = await search({});
    const text = JSON.stringify(res.body);
    for (const key of ['phone', 'ownerId', 'owner_id', 'PublicId', 'public_id', 'rejectReason']) {
      expect(text).not.toContain(key);
    }
    const card = bodyOf(res).data[0] as ShopCard;
    expect(Object.keys(card).sort()).toEqual(
      [
        'area',
        'avgRating',
        'categories',
        'city',
        'coverUrl',
        'distanceKm',
        'id',
        'isOpenNow',
        'lat',
        'lng',
        'logoUrl',
        'minPrice',
        'name',
        'reviewCount',
        'slug',
      ].sort(),
    );
  });

  it('cities lists listed cities with approved shop counts', async () => {
    // Since task 9.7 the list comes from the admin-managed `cities` table.
    const unlisted = await request(testApp()).get('/api/v1/shops/cities');
    expect((unlisted.body as { data: CityOption[] }).data.find((c) => c.city === CITY)).toBe(
      undefined,
    );
    await db.insert(cities).values({ name: CITY, slug: `testabad-${suffix}`.toLowerCase() });
    try {
      const res = await request(testApp()).get('/api/v1/shops/cities');
      expect(res.status).toBe(200);
      const mine = (res.body as { data: CityOption[] }).data.find((c) => c.city === CITY);
      expect(mine).toEqual({ city: CITY, shopCount: 4 });
    } finally {
      await db.delete(cities).where(eq(cities.name, CITY));
    }
  });

  it('a staff deactivation makes their only service unbookable', async () => {
    const fixture = await createPublicShop(PREFIX, {
      name: 'Solo Staff Test',
      city: CITY,
      services: [{ price: 777, categoryId: haircut }],
    });
    await db.update(staff).set({ isActive: false }).where(eq(staff.id, fixture.ownerStaffId));
    const card = bodyOf(await search({ q: 'solo staff' })).data[0]!;
    expect(card.minPrice).toBeNull();
    expect(card.categories).toEqual([]);
    await db.update(shops).set({ status: 'suspended' }).where(eq(shops.id, fixture.shop.id));
    await db.delete(services).where(eq(services.shopId, fixture.shop.id));
  });
});
