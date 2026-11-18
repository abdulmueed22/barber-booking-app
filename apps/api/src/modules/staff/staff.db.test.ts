import type { ApiErrorBody, StaffMember } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings, services, staff } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { FakeImageStore } from '../../test/fake-image-store';
import { createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+staff-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const memberOf = (res: { body: unknown }) => res.body as StaffMember;

async function barberWithShop() {
  const user = await createTestUser(PREFIX, 'barber');
  const shop = await createShopFor(user);
  const [owner] = await db.select({ id: staff.id }).from(staff).where(eq(staff.shopId, shop.id));
  const svc = await db
    .insert(services)
    .values([
      { shopId: shop.id, name: 'Haircut', durationMin: 30, price: 800, sortOrder: 0 },
      { shopId: shop.id, name: 'Beard trim', durationMin: 15, price: 400, sortOrder: 1 },
    ])
    .returning({ id: services.id, name: services.name });
  const haircut = svc.find((s) => s.name === 'Haircut')!.id;
  const beard = svc.find((s) => s.name === 'Beard trim')!.id;
  return { user, shop, ownerStaffId: owner!.id, haircut, beard };
}

const post = (user: TestUser, body: Record<string, unknown>, store = new FakeImageStore()) =>
  request(testApp({ imageStore: store }))
    .post('/api/v1/barber/staff')
    .set('Cookie', user.cookie)
    .send(body);

const patch = (
  user: TestUser,
  id: string,
  body: Record<string, unknown>,
  store = new FakeImageStore(),
) =>
  request(testApp({ imageStore: store }))
    .patch(`/api/v1/barber/staff/${id}`)
    .set('Cookie', user.cookie)
    .send(body);

const del = (user: TestUser, id: string, store = new FakeImageStore()) =>
  request(testApp({ imageStore: store }))
    .delete(`/api/v1/barber/staff/${id}`)
    .set('Cookie', user.cookie);

describe.skipIf(!runDbTests)('staff routes (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('create staff with services', async () => {
    const { user, shop, haircut } = await barberWithShop();
    const store = new FakeImageStore();
    const photo = store.add(`barber-booking/shops/${shop.id}/staff/bilal`);
    const res = await post(
      user,
      { name: 'Bilal Khan', serviceIds: [haircut], photoPublicId: photo },
      store,
    );

    expect(res.status).toBe(201);
    expect(memberOf(res)).toMatchObject({
      name: 'Bilal Khan',
      isActive: true,
      isOwner: false,
      serviceIds: [haircut],
      services: [{ id: haircut, name: 'Haircut' }],
      photoUrl: `https://res.cloudinary.com/test/image/upload/${photo}.jpg`,
    });
    expect(res.text).not.toContain('PublicId');
  });

  it("list shows each member's services", async () => {
    const { user, haircut, beard } = await barberWithShop();
    await post(user, { name: 'Bilal Khan', serviceIds: [beard, haircut] });
    const res = await request(testApp()).get('/api/v1/barber/staff').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    const list = (res.body as { data: StaffMember[] }).data;
    expect(list.map((m) => m.name)).toEqual(['Bilal Khan', 'Test Barber']);
    expect(list[0]?.services.map((s) => s.name)).toEqual(['Haircut', 'Beard trim']);
    expect(list[1]).toMatchObject({ isOwner: true, serviceIds: [] });
  });

  it('patch replaces service set', async () => {
    const { user, haircut, beard } = await barberWithShop();
    const created = memberOf(await post(user, { name: 'Bilal Khan', serviceIds: [haircut] }));
    const res = await patch(user, created.id, { serviceIds: [beard] });

    expect(res.status).toBe(200);
    expect(memberOf(res).serviceIds).toEqual([beard]);
  });

  it('deactivate last active staff returns 409 LAST_STAFF', async () => {
    const { user, ownerStaffId } = await barberWithShop();
    const res = await patch(user, ownerStaffId, { isActive: false });
    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('LAST_STAFF');
  });

  it('owner can be deactivated while another barber is active', async () => {
    const { user, ownerStaffId } = await barberWithShop();
    await post(user, { name: 'Bilal Khan' });
    const res = await patch(user, ownerStaffId, { isActive: false, name: 'Owner Renamed' });
    expect(res.status).toBe(200);
    expect(memberOf(res)).toMatchObject({ isActive: false, name: 'Owner Renamed', isOwner: true });
  });

  it('delete owner staff returns 409 OWNER_STAFF', async () => {
    const { user, ownerStaffId } = await barberWithShop();
    await post(user, { name: 'Bilal Khan' });
    const res = await del(user, ownerStaffId);
    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('OWNER_STAFF');
  });

  it('delete booked staff returns 409 STAFF_IN_USE', async () => {
    const { user, shop } = await barberWithShop();
    const created = memberOf(await post(user, { name: 'Bilal Khan' }));
    const customer = await createTestUser(PREFIX, 'customer');
    await db.insert(bookings).values({
      customerId: customer.id,
      shopId: shop.id,
      staffId: created.id,
      startsAt: new Date(Date.now() + 3_600_000),
      endsAt: new Date(Date.now() + 2 * 3_600_000),
      totalPrice: 800,
    });
    const res = await del(user, created.id);
    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('STAFF_IN_USE');
  });

  it('delete unbooked staff', async () => {
    const { user, shop } = await barberWithShop();
    const store = new FakeImageStore();
    const photo = store.add(`barber-booking/shops/${shop.id}/staff/temp`);
    const created = memberOf(
      await post(user, { name: 'Temp Barber', photoPublicId: photo }, store),
    );
    const res = await del(user, created.id, store);
    expect(res.status).toBe(204);
    expect(store.destroyed).toEqual([photo]);
  });

  it('photo outside staff folder returns 400 INVALID_IMAGE', async () => {
    const { user, shop } = await barberWithShop();
    const store = new FakeImageStore();
    const photo = store.add(`barber-booking/shops/${shop.id}/gallery/x`);
    const res = await post(user, { name: 'Bilal Khan', photoPublicId: photo }, store);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('INVALID_IMAGE');
  });

  it('replacing photo destroys old asset', async () => {
    const { user, shop } = await barberWithShop();
    const store = new FakeImageStore();
    const first = store.add(`barber-booking/shops/${shop.id}/staff/first`);
    const second = store.add(`barber-booking/shops/${shop.id}/staff/second`);
    const created = memberOf(await post(user, { name: 'Bilal Khan', photoPublicId: first }, store));
    const res = await patch(user, created.id, { photoPublicId: second }, store);

    expect(res.status).toBe(200);
    expect(memberOf(res).photoUrl).toContain('second');
    expect(store.destroyed).toEqual([first]);
  });

  it('serviceIds of another shop return 403 NOT_OWNER', async () => {
    const other = await barberWithShop();
    const { user } = await barberWithShop();
    const res = await post(user, { name: 'Bilal Khan', serviceIds: [other.haircut] });
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });

  it('401', async () => {
    expect((await request(testApp()).get('/api/v1/barber/staff')).status).toBe(401);
  });

  it('403 for customer', async () => {
    const customer = await createTestUser(PREFIX, 'customer');
    expect((await post(customer, { name: 'X Person' })).status).toBe(403);
  });

  it('403 for admin', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    expect((await post(admin, { name: 'X Person' })).status).toBe(403);
  });

  it("patch other shop's staff returns 403 NOT_OWNER", async () => {
    const other = await barberWithShop();
    const { user } = await barberWithShop();
    const res = await patch(user, other.ownerStaffId, { name: 'Taken Over' });
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });
});
