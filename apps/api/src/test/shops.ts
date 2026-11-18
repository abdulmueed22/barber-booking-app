import type { MyShop } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { expect } from 'vitest';
import { createApp, type AppDeps } from '../app';
import { db } from '../db/client';
import { services, shops, staff, staffServices } from '../db/schema';
import { createTestUser, type TestUser } from './users';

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

export type PublicShopFixture = {
  user: TestUser;
  shop: MyShop;
  ownerStaffId: string;
  serviceIds: string[];
};

export type FixtureService = {
  name?: string;
  price: number;
  categoryId?: string | null;
  isActive?: boolean;
  /** false = no staff offers it (not bookable). */
  staffed?: boolean;
};

/**
 * An approved shop for public-route tests: a new barber, the shop, owner staff, default hours,
 * and the given services. Pass a unique `city` so seed shops never mix into results.
 */
export async function createPublicShop(
  prefix: string,
  options: {
    name: string;
    city: string;
    area?: string | null;
    lat?: number | null;
    lng?: number | null;
    avgRating?: number;
    reviewCount?: number;
    status?: 'approved' | 'pending' | 'rejected' | 'suspended';
    services?: FixtureService[];
  },
): Promise<PublicShopFixture> {
  const user = await createTestUser(prefix, 'barber');
  const shop = await createShopFor(user, { name: options.name });
  const status = options.status ?? 'approved';
  await db
    .update(shops)
    .set({
      status,
      city: options.city,
      area: options.area === undefined ? 'Gulberg' : options.area,
      address: '12 Main Boulevard',
      lat: options.lat === undefined ? 31.52 : options.lat,
      lng: options.lng === undefined ? 74.35 : options.lng,
      avgRating: options.avgRating ?? 0,
      reviewCount: options.reviewCount ?? 0,
      submittedAt: new Date(),
      approvedAt: status === 'approved' ? new Date() : null,
    })
    .where(eq(shops.id, shop.id));
  const [owner] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(eq(staff.shopId, shop.id))
    .limit(1);
  const serviceIds: string[] = [];
  for (const [index, s] of (options.services ?? [{ price: 800 }]).entries()) {
    const [row] = await db
      .insert(services)
      .values({
        shopId: shop.id,
        name: s.name ?? `Service ${index + 1}`,
        durationMin: 30,
        price: s.price,
        categoryId: s.categoryId ?? null,
        isActive: s.isActive ?? true,
        sortOrder: index,
      })
      .returning({ id: services.id });
    if (s.staffed !== false) {
      await db.insert(staffServices).values({ staffId: owner!.id, serviceId: row!.id });
    }
    serviceIds.push(row!.id);
  }
  return { user, shop, ownerStaffId: owner!.id, serviceIds };
}
