import type { ApiErrorBody, MyShop } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { shopHours, shops, staff } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { completeShop, createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';

const PREFIX = 'test+shops-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const shopOf = (res: { body: unknown }) => res.body as MyShop;
const barber = () => createTestUser(PREFIX, 'barber', 'Owner Name');

describe.skipIf(!runDbTests)('barber shop routes (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  describe('POST /api/v1/barber/shop', () => {
    it('barber creates shop as pending draft', async () => {
      const user = await barber();
      const res = await request(testApp())
        .post('/api/v1/barber/shop')
        .set('Cookie', user.cookie)
        .send({ name: 'Royal Cuts', phone: '0300-123 4567', description: 'Classic fades' });

      expect(res.status).toBe(201);
      expect(shopOf(res)).toMatchObject({
        name: 'Royal Cuts',
        phone: '03001234567',
        description: 'Classic fades',
        status: 'pending',
        submittedAt: null,
        timezone: 'Asia/Karachi',
      });
      expect(shopOf(res).slug).toMatch(/^royal-cuts(-\d+)?$/);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('create adds owner staff and 7 hours rows', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      const staffRows = await db.select().from(staff).where(eq(staff.shopId, shop.id));
      const hours = await db.select().from(shopHours).where(eq(shopHours.shopId, shop.id));

      expect(staffRows).toHaveLength(1);
      expect(staffRows[0]).toMatchObject({ userId: user.id, name: 'Owner Name', isActive: true });
      expect(hours).toHaveLength(7);
      expect(shop.hours.find((h) => h.weekday === 0)).toMatchObject({ isClosed: true });
      expect(shop.hours.find((h) => h.weekday === 1)).toMatchObject({
        isClosed: false,
        opensAt: '10:00',
        closesAt: '20:00',
      });
      expect(shop.counts).toEqual({ activeServices: 0, activeStaff: 1 });
    });

    it('second create returns 409 SHOP_EXISTS', async () => {
      const user = await barber();
      await createShopFor(user);
      const res = await request(testApp())
        .post('/api/v1/barber/shop')
        .set('Cookie', user.cookie)
        .send({ name: 'Second', phone: '03001234567' });

      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('SHOP_EXISTS');
    });

    it('parallel creates give one 201 and one 409', async () => {
      const user = await barber();
      const send = () =>
        request(testApp())
          .post('/api/v1/barber/shop')
          .set('Cookie', user.cookie)
          .send({ name: 'Parallel Shop', phone: '03001234567' });
      const results = await Promise.all([send(), send()]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(errorOf(results.find((r) => r.status === 409)!).code).toBe('SHOP_EXISTS');
    });

    it('duplicate name gets -2 slug', async () => {
      const name = `Twin Blades ${Date.now()}`;
      const first = await createShopFor(await barber(), { name });
      const second = await createShopFor(await barber(), { name });

      expect(second.slug).toBe(`${first.slug}-2`);
    });

    it('401 without login', async () => {
      const res = await request(testApp())
        .post('/api/v1/barber/shop')
        .send({ name: 'X Shop', phone: '03001234567' });
      expect(res.status).toBe(401);
    });

    it('403 for customer', async () => {
      const customer = await createTestUser(PREFIX, 'customer');
      const res = await request(testApp())
        .post('/api/v1/barber/shop')
        .set('Cookie', customer.cookie)
        .send({ name: 'X Shop', phone: '03001234567' });
      expect(res.status).toBe(403);
      expect(errorOf(res).code).toBe('FORBIDDEN');
    });

    it('403 for admin', async () => {
      const admin = await createTestUser(PREFIX, 'admin');
      const res = await request(testApp()).get('/api/v1/barber/shop').set('Cookie', admin.cookie);
      expect(res.status).toBe(403);
      expect(errorOf(res).code).toBe('FORBIDDEN');
    });
  });

  describe('GET and PATCH /api/v1/barber/shop', () => {
    it('GET returns 404 NO_SHOP before create', async () => {
      const user = await barber();
      const res = await request(testApp()).get('/api/v1/barber/shop').set('Cookie', user.cookie);
      expect(res.status).toBe(404);
      expect(errorOf(res).code).toBe('NO_SHOP');
    });

    it('GET returns own shop with hours and counts', async () => {
      const user = await barber();
      const created = await createShopFor(user);
      const res = await request(testApp()).get('/api/v1/barber/shop').set('Cookie', user.cookie);

      expect(res.status).toBe(200);
      expect(shopOf(res).id).toBe(created.id);
      expect(shopOf(res).hours.map((h) => h.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(shopOf(res).photos).toEqual([]);
      expect(shopOf(res).counts.activeStaff).toBe(1);
    });

    it('PATCH updates address and pin', async () => {
      const user = await barber();
      const created = await createShopFor(user);
      const res = await request(testApp())
        .patch('/api/v1/barber/shop')
        .set('Cookie', user.cookie)
        .send({ address: '5 Mall Road', city: 'Lahore', area: 'Gulberg', lat: 31.5, lng: 74.3 });

      expect(res.status).toBe(200);
      expect(shopOf(res)).toMatchObject({
        address: '5 Mall Road',
        city: 'Lahore',
        area: 'Gulberg',
        lat: 31.5,
        lng: 74.3,
        slug: created.slug,
      });
    });

    it('PATCH rejects lat without lng', async () => {
      const user = await barber();
      await createShopFor(user);
      const res = await request(testApp())
        .patch('/api/v1/barber/shop')
        .set('Cookie', user.cookie)
        .send({ lat: 31.5 });
      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });

    it('PATCH rejects status field', async () => {
      const user = await barber();
      await createShopFor(user);
      const res = await request(testApp())
        .patch('/api/v1/barber/shop')
        .set('Cookie', user.cookie)
        .send({ status: 'approved' });
      expect(res.status).toBe(400);
    });

    it("barber B cannot read or change barber A's shop", async () => {
      const userA = await barber();
      const shopA = await createShopFor(userA, { name: 'Shop Of A' });
      const userB = await barber();

      const read = await request(testApp()).get('/api/v1/barber/shop').set('Cookie', userB.cookie);
      const write = await request(testApp())
        .patch('/api/v1/barber/shop')
        .set('Cookie', userB.cookie)
        .send({ name: 'Hijacked' });

      expect(read.status).toBe(404);
      expect(write.status).toBe(404);
      expect(errorOf(write).code).toBe('NO_SHOP');
      const [row] = await db.select({ name: shops.name }).from(shops).where(eq(shops.id, shopA.id));
      expect(row?.name).toBe('Shop Of A');
    });

    it('response never contains password hash or public ids', async () => {
      const user = await barber();
      await createShopFor(user);
      const res = await request(testApp()).get('/api/v1/barber/shop').set('Cookie', user.cookie);
      expect(res.text).not.toMatch(/hash|publicId|public_id|ownerId/i);
    });
  });

  describe('POST /api/v1/barber/shop/submit', () => {
    const submit = (cookie: string) =>
      request(testApp()).post('/api/v1/barber/shop/submit').set('Cookie', cookie);

    it('submit lists every missing field', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      await db
        .update(shopHours)
        .set({ isClosed: true, opensAt: null, closesAt: null })
        .where(eq(shopHours.shopId, shop.id));
      const res = await submit(user.cookie);

      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('SHOP_INCOMPLETE');
      expect(errorOf(res).details).toEqual({
        missing: ['address', 'city', 'location', 'hours', 'services'],
      });
    });

    it('submit moves draft to pending with submitted_at', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      await completeShop(shop.id);
      const res = await submit(user.cookie);

      expect(res.status).toBe(200);
      expect(shopOf(res).status).toBe('pending');
      expect(shopOf(res).submittedAt).not.toBeNull();
    });

    it('submit twice returns 409 INVALID_SHOP_STATUS', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      await completeShop(shop.id);
      await submit(user.cookie);
      const res = await submit(user.cookie);
      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('INVALID_SHOP_STATUS');
    });

    it('submit moves rejected to pending and clears reason', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      await completeShop(shop.id);
      await db
        .update(shops)
        .set({ status: 'rejected', rejectReason: 'Blurry photos', submittedAt: new Date(0) })
        .where(eq(shops.id, shop.id));
      const res = await submit(user.cookie);

      expect(res.status).toBe(200);
      expect(shopOf(res)).toMatchObject({ status: 'pending', rejectReason: null });
      expect(new Date(shopOf(res).submittedAt!).getTime()).toBeGreaterThan(0);
    });

    it('submit on approved returns 409 INVALID_SHOP_STATUS', async () => {
      const user = await barber();
      const shop = await createShopFor(user);
      await completeShop(shop.id);
      await db.update(shops).set({ status: 'approved' }).where(eq(shops.id, shop.id));
      const res = await submit(user.cookie);
      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('INVALID_SHOP_STATUS');
    });

    it('submit without a shop returns 404 NO_SHOP', async () => {
      const user = await barber();
      const res = await submit(user.cookie);
      expect(res.status).toBe(404);
      expect(errorOf(res).code).toBe('NO_SHOP');
    });
  });
});
