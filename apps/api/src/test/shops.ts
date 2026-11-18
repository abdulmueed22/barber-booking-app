import type { MyShop } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { expect } from 'vitest';
import { createApp, type AppDeps } from '../app';
import { db } from '../db/client';
import { services, shops, staff, staffServices } from '../db/schema';
import type { TestUser } from './users';

/** A fresh app per call, so per-app rate limiters never carry over between tests. */
export const testApp = (deps: Partial<AppDeps> = {}) =>
  createApp({ pingDb: () => Promise.resolve(), ...deps });

/** Creates a draft shop for `user` through the API. */
export async function createShopFor(
  user: TestUser,
  body: Record<string, unknown> = {},
): Promise<MyShop> {
  const res = await request(testApp())
    .post('/api/v1/barber/shop')
    .set('Cookie', user.cookie)
    .send({ name: 'Test Fade Studio', phone: '03001234567', ...body });
  expect(res.status).toBe(201);
  return res.body as MyShop;
}

/** Fills everything submit needs, straight in the database: address, pin and one bookable service. */
export async function completeShop(
  shopId: string,
): Promise<{ serviceId: string; staffId: string }> {
  await db
    .update(shops)
    .set({ address: '12 Main Boulevard', city: 'Lahore', lat: 31.52, lng: 74.35 })
    .where(eq(shops.id, shopId));
  const [owner] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(eq(staff.shopId, shopId))
    .limit(1);
  const [service] = await db
    .insert(services)
    .values({ shopId, name: 'Haircut', durationMin: 30, price: 800 })
    .returning({ id: services.id });
  await db.insert(staffServices).values({ staffId: owner!.id, serviceId: service!.id });
  return { serviceId: service!.id, staffId: owner!.id };
}
