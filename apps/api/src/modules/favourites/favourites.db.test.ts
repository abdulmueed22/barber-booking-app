import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, Paginated, ShopCard } from '@barber/shared';
import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { favourites, shops } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+favourites-';
const BULK = `bulkfav${randomUUID().slice(0, 8)}`;
const CITY = `Favtown ${randomUUID().slice(0, 8)}`;

const api = () => request(testApp());
const add = (user: TestUser, shopId: string) =>
  api().post(`/api/v1/favourites/${shopId}`).set('Cookie', user.cookie);
const remove = (user: TestUser, shopId: string) =>
  api().delete(`/api/v1/favourites/${shopId}`).set('Cookie', user.cookie);
const list = (user: TestUser, query: Record<string, number> = {}) =>
  api().get('/api/v1/favourites').query(query).set('Cookie', user.cookie);
const ids = (user: TestUser) => api().get('/api/v1/favourites/ids').set('Cookie', user.cookie);
const idsOf = async (user: TestUser) => ((await ids(user)).body as { data: string[] }).data;

let customerA: TestUser;
let customerB: TestUser;
let barber: TestUser;
let admin: TestUser;
let first: PublicShopFixture;
let second: PublicShopFixture;
let pending: PublicShopFixture;

describe.skipIf(!runDbTests)('favourites routes (real database)', () => {
  beforeAll(async () => {
    customerA = await createTestUser(PREFIX, 'customer', 'Customer A');
    customerB = await createTestUser(PREFIX, 'customer', 'Customer B');
    barber = await createTestUser(PREFIX, 'barber');
    admin = await createTestUser(PREFIX, 'admin', 'Test Admin');
    first = await createPublicShop(PREFIX, { name: 'Fav First', city: CITY });
    second = await createPublicShop(PREFIX, { name: 'Fav Second', city: CITY });
    pending = await createPublicShop(PREFIX, {
      name: 'Fav Pending',
      city: CITY,
      status: 'pending',
    });
  });

  afterAll(async () => {
    await db.execute(sql`DELETE FROM shops WHERE slug LIKE ${`${BULK}-%`}`);
    await db.execute(sql`DELETE FROM users WHERE email LIKE ${`${BULK}-%`}`);
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('customer adds and lists a favourite', async () => {
    expect((await add(customerA, first.shop.id)).status).toBe(204);
    const res = await list(customerA);
    expect(res.status).toBe(200);
    const body = res.body as Paginated<ShopCard>;
    expect(body.data.map((c) => c.name)).toEqual(['Fav First']);
    expect(body.meta).toEqual({ page: 1, limit: 12, total: 1 });
    expect(body.data[0]!.distanceKm).toBeNull();
  });

  it('lists newest saved first', async () => {
    await add(customerA, second.shop.id);
    const body = (await list(customerA)).body as Paginated<ShopCard>;
    expect(body.data.map((c) => c.name)).toEqual(['Fav Second', 'Fav First']);
  });

  it('add twice is 204 and stores one row', async () => {
    expect((await add(customerA, first.shop.id)).status).toBe(204);
    const rows = await db
      .select()
      .from(favourites)
      .where(and(eq(favourites.customerId, customerA.id), eq(favourites.shopId, first.shop.id)));
    expect(rows).toHaveLength(1);
  });

  it('delete is idempotent', async () => {
    await add(customerB, first.shop.id);
    expect((await remove(customerB, first.shop.id)).status).toBe(204);
    expect((await remove(customerB, first.shop.id)).status).toBe(204);
    expect(await idsOf(customerB)).toEqual([]);
  });

  it('ids lists only public shops', async () => {
    const before = await idsOf(customerA);
    expect(before).toContain(first.shop.id);
    // A pending favourite row (e.g. saved before suspension) is not listed.
    await db.insert(favourites).values({ customerId: customerA.id, shopId: pending.shop.id });
    expect(await idsOf(customerA)).not.toContain(pending.shop.id);
  });

  it('list hides suspended shop but keeps row', async () => {
    await db.update(shops).set({ status: 'suspended' }).where(eq(shops.id, second.shop.id));
    const body = (await list(customerA)).body as Paginated<ShopCard>;
    expect(body.data.map((c) => c.id)).not.toContain(second.shop.id);
    expect(body.meta.total).toBe(1);
    const row = await db
      .select()
      .from(favourites)
      .where(and(eq(favourites.customerId, customerA.id), eq(favourites.shopId, second.shop.id)));
    expect(row).toHaveLength(1);
    // Delete still works for the suspended shop.
    expect((await remove(customerA, second.shop.id)).status).toBe(204);
    await db.update(shops).set({ status: 'approved' }).where(eq(shops.id, second.shop.id));
  });

  it('404 when adding pending shop', async () => {
    const res = await add(customerB, pending.shop.id);
    expect(res.status).toBe(404);
    expect((res.body as ApiErrorBody).error).toEqual({
      code: 'NOT_FOUND',
      message: 'Shop not found',
    });
  });

  it('404 for unknown shop', async () => {
    expect((await add(customerB, randomUUID())).status).toBe(404);
  });

  it('400 for malformed shop id', async () => {
    expect((await add(customerB, 'not-a-uuid')).status).toBe(400);
    expect((await remove(customerB, 'not-a-uuid')).status).toBe(400);
  });

  it('customer B never sees customer A favourites', async () => {
    await add(customerB, second.shop.id);
    expect(await idsOf(customerB)).toEqual([second.shop.id]);
    const body = (await list(customerB)).body as Paginated<ShopCard>;
    expect(body.data.map((c) => c.id)).toEqual([second.shop.id]);
    // B removing A's shop changes nothing for A.
    await remove(customerB, first.shop.id);
    expect(await idsOf(customerA)).toContain(first.shop.id);
  });

  it('every favourites route gives 401 to guests and 403 to barber and admin', async () => {
    const routes: [method: 'get' | 'post' | 'delete', path: string][] = [
      ['get', '/api/v1/favourites'],
      ['get', '/api/v1/favourites/ids'],
      ['post', `/api/v1/favourites/${first.shop.id}`],
      ['delete', `/api/v1/favourites/${first.shop.id}`],
    ];
    for (const [method, path] of routes) {
      const guest = await api()[method](path);
      expect(guest.status, `${method} ${path} guest`).toBe(401);
      for (const user of [barber, admin]) {
        const res = await api()[method](path).set('Cookie', user.cookie);
        expect(res.status, `${method} ${path} ${user.role}`).toBe(403);
        expect((res.body as ApiErrorBody).error.code).toBe('FORBIDDEN');
      }
    }
  });

  it('responses send no-store', async () => {
    expect((await ids(customerA)).headers['cache-control']).toBe('no-store');
    expect((await list(customerA)).headers['cache-control']).toBe('no-store');
  });

  it('409 at 200 favourites and already saved is 204 at the limit', async () => {
    const heavy = await createTestUser(PREFIX, 'customer', 'Heavy Saver');
    await db.execute(sql`
      INSERT INTO users (name, email, password_hash, role)
      SELECT 'Bulk ' || g, ${BULK} || '-' || g || '@example.com', 'x', 'barber'
      FROM generate_series(1, 199) g`);
    await db.execute(sql`
      INSERT INTO shops (owner_id, name, slug, status)
      SELECT u.id, 'Bulk shop', ${BULK} || '-' || row_number() OVER (), 'approved'
      FROM users u WHERE u.email LIKE ${`${BULK}-%`}`);
    await db.execute(sql`
      INSERT INTO favourites (customer_id, shop_id)
      SELECT ${heavy.id}::uuid, s.id FROM shops s WHERE s.slug LIKE ${`${BULK}-%`}`);
    // 199 saved: the 200th is allowed.
    expect((await add(heavy, first.shop.id)).status).toBe(204);
    const over = await add(heavy, second.shop.id);
    expect(over.status).toBe(409);
    expect((over.body as ApiErrorBody).error).toEqual({
      code: 'FAVOURITE_LIMIT',
      message: 'You can save up to 200 shops',
    });
    expect((await add(heavy, first.shop.id)).status).toBe(204);
    await db.delete(favourites).where(eq(favourites.customerId, heavy.id));
  });
});
