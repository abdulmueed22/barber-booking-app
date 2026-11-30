import { randomUUID } from 'node:crypto';
import type { SitemapShop } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { users } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { cookieFor, deleteTestUsers } from '../../test/users';

const PREFIX = 'test+sitemap-';
const CITY = `Sitemapville ${randomUUID().slice(0, 8)}`;
const slugsOf = (res: { body: unknown }) =>
  (res.body as { data: SitemapShop[] }).data.map((s) => s.slug);

describe.skipIf(!runDbTests)('GET /api/v1/shops/sitemap (real database)', () => {
  let approved: PublicShopFixture;
  const hidden: PublicShopFixture[] = [];

  beforeAll(async () => {
    approved = await createPublicShop(PREFIX, { name: 'Sitemap Approved', city: CITY });
    for (const status of ['pending', 'rejected', 'suspended'] as const) {
      hidden.push(
        await createPublicShop(PREFIX, { name: `Sitemap ${status}`, city: CITY, status }),
      );
    }
    const inactiveOwner = await createPublicShop(PREFIX, { name: 'Sitemap Inactive', city: CITY });
    await db.update(users).set({ isActive: false }).where(eq(users.id, inactiveOwner.user.id));
    hidden.push(inactiveOwner);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('lists approved shops of active owners only', async () => {
    const res = await request(testApp()).get('/api/v1/shops/sitemap');
    expect(res.status).toBe(200);
    const slugs = slugsOf(res);
    expect(slugs).toContain(approved.shop.slug);
    for (const shop of hidden) expect(slugs).not.toContain(shop.shop.slug);
    const entry = (res.body as { data: SitemapShop[] }).data.find(
      (s) => s.slug === approved.shop.slug,
    );
    expect(new Date(entry!.updatedAt).toISOString()).toBe(entry!.updatedAt);
  });

  it('sets the public cache header', async () => {
    const res = await request(testApp()).get('/api/v1/shops/sitemap');
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
  });

  it('guest and logged-in barber get the same body (public route, no denied role)', async () => {
    const guest = await request(testApp()).get('/api/v1/shops/sitemap');
    const barber = await request(testApp())
      .get('/api/v1/shops/sitemap')
      .set('Cookie', cookieFor({ id: approved.user.id, role: 'barber' }));
    expect(barber.status).toBe(200);
    expect(barber.body).toEqual(guest.body);
  });
});
