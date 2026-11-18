import type { ApiErrorBody, MyShop, ShopPhoto } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { shopPhotos, shops } from '../../db/schema';
import { logger } from '../../lib/logger';
import { runDbTests } from '../../test/db';
import { FakeImageStore } from '../../test/fake-image-store';
import { createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+photos-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

async function barberWithShop() {
  const user = await createTestUser(PREFIX, 'barber');
  const shop = await createShopFor(user);
  const store = new FakeImageStore();
  const folder = (purpose: string) => `barber-booking/shops/${shop.id}/${purpose}`;
  return { user, shop, store, folder };
}

const put = (user: TestUser, store: FakeImageStore, path: string, publicId: string) =>
  request(testApp({ imageStore: store }))
    .put(`/api/v1/barber/shop/${path}`)
    .set('Cookie', user.cookie)
    .send({ publicId });

const addPhoto = (user: TestUser, store: FakeImageStore, publicId: string) =>
  request(testApp({ imageStore: store }))
    .post('/api/v1/barber/shop/photos')
    .set('Cookie', user.cookie)
    .send({ publicId });

async function seedPhotos(shopId: string, n: number) {
  await db.insert(shopPhotos).values(
    Array.from({ length: n }, (_, i) => ({
      shopId,
      url: `https://res.cloudinary.com/test/image/upload/seed-${i}.jpg`,
      publicId: `barber-booking/shops/${shopId}/gallery/seed-${i}`,
      sortOrder: i,
    })),
  );
}

describe.skipIf(!runDbTests)('photo routes (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('save logo stores secure url', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('logo')}/l1`, { format: 'png' });
    const res = await put(user, store, 'logo', id);

    expect(res.status).toBe(200);
    expect((res.body as MyShop).logoUrl).toBe(
      `https://res.cloudinary.com/test/image/upload/${id}.jpg`,
    );
  });

  it('replace cover destroys old asset', async () => {
    const { user, store, folder } = await barberWithShop();
    const first = store.add(`${folder('cover')}/c1`);
    const second = store.add(`${folder('cover')}/c2`);
    await put(user, store, 'cover', first);
    const res = await put(user, store, 'cover', second);

    expect(res.status).toBe(200);
    expect((res.body as MyShop).coverUrl).toContain('c2');
    expect(store.destroyed).toEqual([first]);
  });

  it('seed cover without public id is replaced without destroy', async () => {
    const { user, shop, store, folder } = await barberWithShop();
    await db
      .update(shops)
      .set({ coverUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' })
      .where(eq(shops.id, shop.id));
    const res = await put(user, store, 'cover', store.add(`${folder('cover')}/new`));
    expect(res.status).toBe(200);
    expect(store.destroyed).toEqual([]);
  });

  it('delete logo clears it and removes the asset', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('logo')}/l1`);
    await put(user, store, 'logo', id);
    const res = await request(testApp({ imageStore: store }))
      .delete('/api/v1/barber/shop/logo')
      .set('Cookie', user.cookie);
    expect(res.status).toBe(200);
    expect((res.body as MyShop).logoUrl).toBeNull();
    expect(store.destroyed).toEqual([id]);
  });

  it('add 10 photos then 11th returns 409 PHOTO_LIMIT and destroys upload', async () => {
    const { user, shop, store, folder } = await barberWithShop();
    await seedPhotos(shop.id, 9);
    const tenth = await addPhoto(user, store, store.add(`${folder('gallery')}/p10`));
    expect(tenth.status).toBe(201);
    expect((tenth.body as ShopPhoto).sortOrder).toBe(9);

    const extra = store.add(`${folder('gallery')}/p11`);
    const res = await addPhoto(user, store, extra);
    expect(res.status).toBe(409);
    expect(errorOf(res)).toMatchObject({
      code: 'PHOTO_LIMIT',
      message: 'A shop can have up to 10 photos. Delete one first.',
    });
    expect(store.destroyed).toEqual([extra]);
  });

  it('parallel 10th and 11th give one 201 and one 409', async () => {
    const { user, shop, store, folder } = await barberWithShop();
    await seedPhotos(shop.id, 9);
    const a = store.add(`${folder('gallery')}/pa`);
    const b = store.add(`${folder('gallery')}/pb`);
    const results = await Promise.all([addPhoto(user, store, a), addPhoto(user, store, b)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const rows = await db.select().from(shopPhotos).where(eq(shopPhotos.shopId, shop.id));
    expect(rows).toHaveLength(10);
  });

  it('same photo twice returns 409 CONFLICT', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('gallery')}/dup`);
    expect((await addPhoto(user, store, id)).status).toBe(201);
    const res = await addPhoto(user, store, id);
    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('CONFLICT');
  });

  it('delete photo removes cloudinary asset', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('gallery')}/del`);
    const photo = (await addPhoto(user, store, id)).body as ShopPhoto;
    const res = await request(testApp({ imageStore: store }))
      .delete(`/api/v1/barber/shop/photos/${photo.id}`)
      .set('Cookie', user.cookie);
    expect(res.status).toBe(204);
    expect(store.destroyed).toEqual([id]);
  });

  it('cloudinary destroy failure still returns 204 and logs warning', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('gallery')}/fail`);
    const photo = (await addPhoto(user, store, id)).body as ShopPhoto;
    store.failDestroy = true;
    const warn = vi.spyOn(logger, 'warn');
    const res = await request(testApp({ imageStore: store }))
      .delete(`/api/v1/barber/shop/photos/${photo.id}`)
      .set('Cookie', user.cookie);

    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ publicId: id }),
      'Cloudinary delete failed',
    );
    const rows = await db.select().from(shopPhotos).where(eq(shopPhotos.id, photo.id));
    expect(rows).toHaveLength(0);
  });

  it('reorder photos', async () => {
    const { user, store, folder } = await barberWithShop();
    const a = (await addPhoto(user, store, store.add(`${folder('gallery')}/a`))).body as ShopPhoto;
    const b = (await addPhoto(user, store, store.add(`${folder('gallery')}/b`))).body as ShopPhoto;
    const res = await request(testApp({ imageStore: store }))
      .put('/api/v1/barber/shop/photos/order')
      .set('Cookie', user.cookie)
      .send({ ids: [b.id, a.id] });
    expect(res.status).toBe(200);
    expect((res.body as { data: ShopPhoto[] }).data.map((p) => p.id)).toEqual([b.id, a.id]);
  });

  it('gif returns 400 INVALID_IMAGE', async () => {
    const { user, store, folder } = await barberWithShop();
    const id = store.add(`${folder('gallery')}/anim`, { format: 'gif' });
    const res = await addPhoto(user, store, id);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('INVALID_IMAGE');
  });

  it('public id from another shop folder returns 400 INVALID_IMAGE', async () => {
    const { user, store } = await barberWithShop();
    const other = await barberWithShop();
    const id = store.add(`${other.folder('gallery')}/theirs`);
    const res = await addPhoto(user, store, id);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('INVALID_IMAGE');
  });

  it('401', async () => {
    const res = await request(testApp()).post('/api/v1/barber/shop/photos').send({ publicId: 'x' });
    expect(res.status).toBe(401);
  });

  it('403 for customer', async () => {
    const customer = await createTestUser(PREFIX, 'customer');
    expect((await addPhoto(customer, new FakeImageStore(), 'x')).status).toBe(403);
  });

  it('403 for admin', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    expect((await addPhoto(admin, new FakeImageStore(), 'x')).status).toBe(403);
  });

  it('delete photo of another shop returns 403 NOT_OWNER', async () => {
    const owner = await barberWithShop();
    const photo = (
      await addPhoto(owner.user, owner.store, owner.store.add(`${owner.folder('gallery')}/x`))
    ).body as ShopPhoto;
    const { user, store } = await barberWithShop();
    const res = await request(testApp({ imageStore: store }))
      .delete(`/api/v1/barber/shop/photos/${photo.id}`)
      .set('Cookie', user.cookie);
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('NOT_OWNER');
  });
});
