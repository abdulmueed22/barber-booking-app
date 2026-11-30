import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, ServiceItem } from '@barber/shared';
import { eq, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookingServices, bookings, categories, staff } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+services-';
const CATEGORY_SLUG = 'test-services-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const itemOf = (res: { body: unknown }) => res.body as ServiceItem;
const listOf = (res: { body: unknown }) => (res.body as { data: ServiceItem[] }).data;

let activeCategoryId = '';
let inactiveCategoryId = '';

async function barberWithShop() {
  const user = await createTestUser(PREFIX, 'barber');
  const shop = await createShopFor(user);
  const [owner] = await db.select({ id: staff.id }).from(staff).where(eq(staff.shopId, shop.id));
  return { user, shop, ownerStaffId: owner!.id };
}

const create = (user: TestUser, body: Record<string, unknown> = {}) =>
  request(testApp())
    .post('/api/v1/barber/services')
    .set('Cookie', user.cookie)
    .send({ name: 'Skin fade', durationMin: 45, price: 1200, ...body });

describe.skipIf(!runDbTests)('services routes (real database)', () => {
  beforeAll(async () => {
    const suffix = randomUUID().slice(0, 8);
    const rows = await db
      .insert(categories)
      .values([
        { name: `Test Active ${suffix}`, slug: `${CATEGORY_SLUG}a-${suffix}`, sortOrder: 99 },
        {
          name: `Test Inactive ${suffix}`,
          slug: `${CATEGORY_SLUG}i-${suffix}`,
          isActive: false,
        },
      ])
      .returning({ id: categories.id, isActive: categories.isActive });
    activeCategoryId = rows.find((r) => r.isActive)!.id;
    inactiveCategoryId = rows.find((r) => !r.isActive)!.id;
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await db.delete(categories).where(like(categories.slug, `${CATEGORY_SLUG}%`));
    await pool.end();
  });

  it('create service assigns all active staff', async () => {
    const { user, ownerStaffId } = await barberWithShop();
    const res = await create(user, { categoryId: activeCategoryId, description: 'Clean' });

    expect(res.status).toBe(201);
    expect(itemOf(res)).toMatchObject({
      name: 'Skin fade',
      durationMin: 45,
      price: 1200,
      isActive: true,
      categoryId: activeCategoryId,
      sortOrder: 0,
      staffIds: [ownerStaffId],
    });
    expect(itemOf(res).categoryName).toMatch(/^Test Active/);
  });

  it('create with staffIds assigns only those', async () => {
    const { user, shop, ownerStaffId } = await barberWithShop();
    const [extra] = await db
      .insert(staff)
      .values({ shopId: shop.id, name: 'Second Barber' })
      .returning({ id: staff.id });
    const res = await create(user, { staffIds: [extra!.id] });

    expect(res.status).toBe(201);
    expect(itemOf(res).staffIds).toEqual([extra!.id]);
    expect(itemOf(res).staffIds).not.toContain(ownerStaffId);
  });

  it('create rejects duration 7', async () => {
    const { user } = await barberWithShop();
    expect((await create(user, { durationMin: 7 })).status).toBe(400);
  });

  it('create rejects price with 3 decimals', async () => {
    const { user } = await barberWithShop();
    expect((await create(user, { price: 10.125 })).status).toBe(400);
  });

  it('create rejects inactive category', async () => {
    const { user } = await barberWithShop();
    const res = await create(user, { categoryId: inactiveCategoryId });
    expect(res.status).toBe(400);
    const details = errorOf(res).details as { fieldErrors: Record<string, string[]> };
    expect(details.fieldErrors.categoryId).toEqual(['Choose a category from the list']);
  });

  it('list includes hidden services', async () => {
    const { user } = await barberWithShop();
    await create(user, { name: 'Visible' });
    await create(user, { name: 'Hidden', isActive: false });
    const res = await request(testApp()).get('/api/v1/barber/services').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(listOf(res).map((s) => [s.name, s.isActive, s.sortOrder])).toEqual([
      ['Visible', true, 0],
      ['Hidden', false, 1],
    ]);
  });

  it('patch hides service', async () => {
    const { user } = await barberWithShop();
    const created = itemOf(await create(user));
    const res = await request(testApp())
      .patch(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(itemOf(res)).toMatchObject({ isActive: false, name: 'Skin fade', price: 1200 });
  });

  it('update keeps a retired category', async () => {
    const { user } = await barberWithShop();
    const created = itemOf(await create(user, { categoryId: activeCategoryId }));
    await db.update(categories).set({ isActive: false }).where(eq(categories.id, activeCategoryId));
    try {
      const res = await request(testApp())
        .patch(`/api/v1/barber/services/${created.id}`)
        .set('Cookie', user.cookie)
        .send({ name: 'Renamed', categoryId: activeCategoryId });
      expect(res.status).toBe(200);
      expect(itemOf(res)).toMatchObject({ name: 'Renamed', categoryId: activeCategoryId });
    } finally {
      await db
        .update(categories)
        .set({ isActive: true })
        .where(eq(categories.id, activeCategoryId));
    }
  });

  it('update cannot switch to a retired category', async () => {
    const { user } = await barberWithShop();
    const created = itemOf(await create(user, { categoryId: activeCategoryId }));
    const res = await request(testApp())
      .patch(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie)
      .send({ categoryId: inactiveCategoryId });
    expect(res.status).toBe(400);
  });

  it('patch with only a name keeps the service visible', async () => {
    const { user } = await barberWithShop();
    const created = itemOf(await create(user, { isActive: false }));
    const res = await request(testApp())
      .patch(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie)
      .send({ name: 'Renamed' });
    expect(itemOf(res)).toMatchObject({ name: 'Renamed', isActive: false });
  });

  it('delete unbooked service', async () => {
    const { user } = await barberWithShop();
    const created = itemOf(await create(user));
    const res = await request(testApp())
      .delete(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie);
    expect(res.status).toBe(204);
  });

  it('delete booked service returns 409 SERVICE_IN_USE', async () => {
    const { user, shop, ownerStaffId } = await barberWithShop();
    const created = itemOf(await create(user));
    const customer = await createTestUser(PREFIX, 'customer');
    const [booking] = await db
      .insert(bookings)
      .values({
        customerId: customer.id,
        shopId: shop.id,
        staffId: ownerStaffId,
        startsAt: new Date(Date.now() + 3_600_000),
        endsAt: new Date(Date.now() + 2 * 3_600_000),
        totalPrice: 1200,
      })
      .returning({ id: bookings.id });
    await db.insert(bookingServices).values({
      bookingId: booking!.id,
      serviceId: created.id,
      serviceName: created.name,
      priceAtBooking: 1200,
      durationAtBooking: 45,
    });
    const res = await request(testApp())
      .delete(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie);

    expect(res.status).toBe(409);
    expect(errorOf(res)).toMatchObject({
      code: 'SERVICE_IN_USE',
      message: 'This service has bookings. Hide it instead.',
    });
  });

  it('reorder sets sort order', async () => {
    const { user } = await barberWithShop();
    const a = itemOf(await create(user, { name: 'A cut' }));
    const b = itemOf(await create(user, { name: 'B cut' }));
    const res = await request(testApp())
      .put('/api/v1/barber/services/order')
      .set('Cookie', user.cookie)
      .send({ ids: [b.id, a.id] });

    expect(res.status).toBe(200);
    expect(listOf(res).map((s) => s.id)).toEqual([b.id, a.id]);
  });

  it('reorder with missing id returns 400', async () => {
    const { user } = await barberWithShop();
    const a = itemOf(await create(user, { name: 'A cut' }));
    await create(user, { name: 'B cut' });
    const res = await request(testApp())
      .put('/api/v1/barber/services/order')
      .set('Cookie', user.cookie)
      .send({ ids: [a.id] });
    expect(res.status).toBe(400);
  });

  it('401', async () => {
    expect((await request(testApp()).get('/api/v1/barber/services')).status).toBe(401);
  });

  it('403 for customer', async () => {
    const customer = await createTestUser(PREFIX, 'customer');
    expect((await create(customer)).status).toBe(403);
  });

  it('403 for admin', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    expect((await create(admin)).status).toBe(403);
  });

  it("patch other shop's service returns 403 NOT_OWNER", async () => {
    const owner = await barberWithShop();
    const created = itemOf(await create(owner.user));
    const { user } = await barberWithShop();
    const res = await request(testApp())
      .patch(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie)
      .send({ price: 1 });
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });

  it("delete other shop's service returns 403 NOT_OWNER", async () => {
    const owner = await barberWithShop();
    const created = itemOf(await create(owner.user));
    const { user } = await barberWithShop();
    const res = await request(testApp())
      .delete(`/api/v1/barber/services/${created.id}`)
      .set('Cookie', user.cookie);
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });

  it('staffIds of another shop return 403 NOT_OWNER', async () => {
    const other = await barberWithShop();
    const { user } = await barberWithShop();
    const res = await create(user, { staffIds: [other.ownerStaffId] });
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });

  it('unknown id returns 404', async () => {
    const { user } = await barberWithShop();
    const res = await request(testApp())
      .patch(`/api/v1/barber/services/${randomUUID()}`)
      .set('Cookie', user.cookie)
      .send({ price: 1 });
    expect(res.status).toBe(404);
  });

  describe('GET /api/v1/categories', () => {
    it('lists active categories in order without login', async () => {
      const res = await request(testApp()).get('/api/v1/categories');
      expect(res.status).toBe(200);
      const ids = (res.body as { data: { id: string }[] }).data.map((c) => c.id);
      expect(ids).toContain(activeCategoryId);
      expect(ids).not.toContain(inactiveCategoryId);
      expect(ids[ids.length - 1]).toBe(activeCategoryId);
    });
  });
});
