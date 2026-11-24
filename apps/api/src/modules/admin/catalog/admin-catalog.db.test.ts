import { randomUUID } from 'node:crypto';
import type { AdminCategory, AdminCity, Category, CityOption, City } from '@barber/shared';
import { and, eq, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs, categories, cities, shops } from '../../../db/schema';
import { runDbTests } from '../../../test/db';
import { codeOf } from '../../../test/http';
import { createPublicShop, testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';

const PREFIX = 'test+admin-catalog-';
/** Every name in this file starts with this tag, so cleanup never touches real rows. */
const TAG = `Zq${randomUUID().slice(0, 6)}`;

let admin: TestUser;

const send = (method: 'post' | 'patch', path: string, body: object) =>
  request(testApp())[method](`/api/v1/admin${path}`).set('Cookie', admin.cookie).send(body);

async function publicCities(): Promise<CityOption[]> {
  const res = await request(testApp()).get('/api/v1/shops/cities');
  return (res.body as { data: CityOption[] }).data;
}

describe.skipIf(!runDbTests)('admin categories and cities (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Catalog Admin');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await db.delete(categories).where(like(categories.name, `${TAG}%`));
    await db.delete(cities).where(like(cities.name, `${TAG}%`));
    await pool.end();
  });

  it('create category generates a slug and logs it', async () => {
    const res = await send('post', '/categories', { name: `${TAG} Hair Spa`, sortOrder: 7 });
    expect(res.status).toBe(201);
    const cat = res.body as AdminCategory;
    expect(cat).toMatchObject({
      name: `${TAG} Hair Spa`,
      slug: `${TAG.toLowerCase()}-hair-spa`,
      sortOrder: 7,
      isActive: true,
      serviceCount: 0,
    });
    const [log] = await db.select().from(adminLogs).where(eq(adminLogs.targetId, cat.id));
    expect(log).toMatchObject({ action: 'category.create', targetType: 'category' });
  });

  it('duplicate name, case-insensitive → 409 CATEGORY_EXISTS', async () => {
    await send('post', '/categories', { name: `${TAG} Threading` });
    const res = await send('post', '/categories', { name: `${TAG} THREADING`.toLowerCase() });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CATEGORY_EXISTS');
  });

  it('deactivated category disappears from GET /categories', async () => {
    const created = (await send('post', '/categories', { name: `${TAG} Waxing` }))
      .body as AdminCategory;
    const before = await request(testApp()).get('/api/v1/categories');
    expect((before.body as { data: Category[] }).data.map((c) => c.id)).toContain(created.id);
    const res = await send('patch', `/categories/${created.id}`, { isActive: false });
    expect(res.status).toBe(200);
    const after = await request(testApp()).get('/api/v1/categories');
    expect((after.body as { data: Category[] }).data.map((c) => c.id)).not.toContain(created.id);
    const list = await request(testApp())
      .get('/api/v1/admin/categories')
      .set('Cookie', admin.cookie);
    expect(
      (list.body as { data: AdminCategory[] }).data.find((c) => c.id === created.id),
    ).toMatchObject({
      isActive: false,
    });
  });

  it('city list counts shops; GET /shops/cities lists only active cities with public shops', async () => {
    const name = `${TAG} Multan`;
    const city = (await send('post', '/cities', { name })).body as AdminCity;
    expect(city.shopCount).toBe(0);
    expect((await publicCities()).map((c) => c.city)).not.toContain(name);

    await createPublicShop(PREFIX, { name: 'Multan Cuts', city: name });
    await createPublicShop(PREFIX, { name: 'Multan Pending', city: name, status: 'pending' });
    const list = await request(testApp()).get('/api/v1/admin/cities').set('Cookie', admin.cookie);
    expect((list.body as { data: AdminCity[] }).data.find((c) => c.id === city.id)?.shopCount).toBe(
      2,
    );
    expect((await publicCities()).find((c) => c.city === name)).toEqual({
      city: name,
      shopCount: 1,
    });

    expect((await send('patch', `/cities/${city.id}`, { isActive: false })).status).toBe(200);
    expect((await publicCities()).map((c) => c.city)).not.toContain(name);
  });

  it('rename city updates matching shops and logs shopsUpdated', async () => {
    const city = (await send('post', '/cities', { name: `${TAG} Sialkot` })).body as AdminCity;
    const s = await createPublicShop(PREFIX, {
      name: 'Sialkot Cuts',
      city: `  ${TAG.toLowerCase()} sialkot `,
    });
    const res = await send('patch', `/cities/${city.id}`, { name: `${TAG} Sialkot City` });
    expect(res.status).toBe(200);
    expect((res.body as AdminCity).name).toBe(`${TAG} Sialkot City`);
    const [shop] = await db.select({ city: shops.city }).from(shops).where(eq(shops.id, s.shop.id));
    expect(shop?.city).toBe(`${TAG} Sialkot City`);
    const [log] = await db
      .select()
      .from(adminLogs)
      .where(and(eq(adminLogs.targetId, city.id), eq(adminLogs.action, 'city.update')));
    expect(log?.details).toMatchObject({ from: `${TAG} Sialkot`, shopsUpdated: 1 });
  });

  it('duplicate city → 409 CITY_EXISTS; unknown ids → 404', async () => {
    await send('post', '/cities', { name: `${TAG} Quetta` });
    expect(codeOf(await send('post', '/cities', { name: `${TAG} QUETTA` }))).toBe('CITY_EXISTS');
    expect(codeOf(await send('patch', `/cities/${randomUUID()}`, { isActive: true }))).toBe(
      'CITY_NOT_FOUND',
    );
    expect(codeOf(await send('patch', `/categories/${randomUUID()}`, { isActive: true }))).toBe(
      'CATEGORY_NOT_FOUND',
    );
  });

  it('GET /cities is public and lists active cities only', async () => {
    const shown = (await send('post', '/cities', { name: `${TAG} Peshawar` })).body as AdminCity;
    const hidden = (await send('post', '/cities', { name: `${TAG} Hyderabad` })).body as AdminCity;
    await send('patch', `/cities/${hidden.id}`, { isActive: false });
    const res = await request(testApp()).get('/api/v1/cities');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    const ids = (res.body as { data: City[] }).data.map((c) => c.id);
    expect(ids).toContain(shown.id);
    expect(ids).not.toContain(hidden.id);
  });

  it('empty PATCH and short names → 400', async () => {
    const city = (await send('post', '/cities', { name: `${TAG} Gilgit` })).body as AdminCity;
    expect((await send('patch', `/cities/${city.id}`, {})).status).toBe(400);
    expect((await send('post', '/categories', { name: ' a ' })).status).toBe(400);
  });
});
