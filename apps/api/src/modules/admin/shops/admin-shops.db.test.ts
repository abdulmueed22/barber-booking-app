import { randomUUID } from 'node:crypto';
import type { AdminShopDetail, AdminShopList } from '@barber/shared';
import { and, count, eq, isNotNull } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs, bookings, shops } from '../../../db/schema';
import { insertTestBooking, pkt } from '../../../test/bookings';
import { runDbTests } from '../../../test/db';
import { codeOf, detailsOf } from '../../../test/http';
import { createPublicShop, createShopFor, testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';
import type { ShopEvents } from '../../shops/events';

const PREFIX = 'test+admin-shops-';
const CITY = `Adminville ${randomUUID().slice(0, 8)}`;

/** Spies are plain properties (not methods), so the type stays assignable to `ShopEvents`. */
function spyEvents(): { [K in keyof ShopEvents]: Mock<ShopEvents[K]> } {
  return {
    approved: vi.fn(() => Promise.resolve()),
    rejected: vi.fn(() => Promise.resolve()),
    suspended: vi.fn(() => Promise.resolve()),
    reactivated: vi.fn(() => Promise.resolve()),
  };
}

let admin: TestUser;

/** A submitted pending shop in the test city, submitted at `submittedAt`. */
async function pendingShop(name: string, submittedAt = new Date()) {
  const s = await createPublicShop(PREFIX, { name, city: CITY, status: 'pending' });
  await db.update(shops).set({ submittedAt }).where(eq(shops.id, s.shop.id));
  return s;
}

const post = (path: string, body: object = {}, events = spyEvents()) =>
  request(testApp({ shopEvents: events }))
    .post(path)
    .set('Cookie', admin.cookie)
    .send(body);

const logsFor = (shopId: string) =>
  db
    .select()
    .from(adminLogs)
    .where(and(eq(adminLogs.targetType, 'shop'), eq(adminLogs.targetId, shopId)));

describe.skipIf(!runDbTests)('admin shops (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Shop Admin');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('lists submitted pending shops oldest first and hides drafts', async () => {
    const tag = randomUUID().slice(0, 6);
    const newer = await pendingShop(`Queue B ${tag}`, new Date('2026-11-20T00:00:00Z'));
    const older = await pendingShop(`Queue A ${tag}`, new Date('2026-11-10T00:00:00Z'));
    const draftOwner = await createTestUser(PREFIX, 'barber');
    await createShopFor(draftOwner, { name: `Queue Draft ${tag}` });

    const res = await request(testApp())
      .get(`/api/v1/admin/shops?q=${encodeURIComponent(tag)}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const body = res.body as AdminShopList;
    expect(body.data.map((s) => s.id)).toEqual([older.shop.id, newer.shop.id]);
    expect(body.data[0]).toMatchObject({ ownerEmail: older.user.email, status: 'pending' });
    expect(body.meta.total).toBe(2);
  });

  it('counts per status, pending counting submitted shops only', async () => {
    const res = await request(testApp()).get('/api/v1/admin/shops').set('Cookie', admin.cookie);
    const { counts } = (res.body as AdminShopList).meta;
    const [row] = await db
      .select({ n: count() })
      .from(shops)
      .where(and(eq(shops.status, 'pending'), isNotNull(shops.submittedAt)));
    expect(counts.pending).toBe(row?.n);
    expect(counts.approved).toBeGreaterThan(0);
  });

  it('q matches owner email and the status filter applies', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Email Match Cuts', city: CITY });
    const res = await request(testApp())
      .get(`/api/v1/admin/shops?status=approved&q=${encodeURIComponent(s.user.email)}`)
      .set('Cookie', admin.cookie);
    expect((res.body as AdminShopList).data.map((x) => x.id)).toEqual([s.shop.id]);
  });

  it('q escapes LIKE wildcards', async () => {
    const res = await request(testApp())
      .get(`/api/v1/admin/shops?status=approved&q=${encodeURIComponent('%_%')}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    expect((res.body as AdminShopList).data).toEqual([]);
  });

  it('detail includes owner, hours, services incl. inactive, and history', async () => {
    const s = await createPublicShop(PREFIX, {
      name: 'Detail Cuts',
      city: CITY,
      services: [{ price: 900 }, { price: 500, isActive: false }],
    });
    const res = await request(testApp())
      .get(`/api/v1/admin/shops/${s.shop.id}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const shop = res.body as AdminShopDetail;
    expect(shop.owner).toMatchObject({ id: s.user.id, email: s.user.email, isActive: true });
    expect(shop.hours).toHaveLength(7);
    expect(shop.services.map((x) => x.isActive)).toEqual([true, false]);
    expect(shop.staff).toHaveLength(1);
    expect(shop.history).toEqual([]);
    expect(JSON.stringify(shop)).not.toContain('passwordHash');
  });

  it('approve sets approved_at, clears reject_reason, shows in search and emits after commit', async () => {
    const s = await pendingShop('Approve Me Cuts');
    await db.update(shops).set({ rejectReason: 'old reason' }).where(eq(shops.id, s.shop.id));
    const events = spyEvents();
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/approve`, {}, events);
    expect(res.status).toBe(200);
    const shop = res.body as AdminShopDetail;
    expect(shop.status).toBe('approved');
    expect(shop.approvedAt).not.toBeNull();
    expect(shop.rejectReason).toBeNull();
    expect(events.approved).toHaveBeenCalledTimes(1);
    expect(events.approved).toHaveBeenCalledWith({ id: s.shop.id });
    expect(shop.history[0]).toMatchObject({ action: 'shop.approve', label: 'Approve Me Cuts' });

    const search = await request(testApp()).get(`/api/v1/shops?city=${encodeURIComponent(CITY)}`);
    expect((search.body as { data: { id: string }[] }).data.map((x) => x.id)).toContain(s.shop.id);
  });

  it('reject requires a 10+ character reason (400)', async () => {
    const s = await pendingShop('Short Reason Cuts');
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/reject`, { reason: '  no  ' });
    expect(res.status).toBe(400);
    expect(await logsFor(s.shop.id)).toHaveLength(0);
  });

  it('reject stores the reason, logs it and emits rejected', async () => {
    const s = await pendingShop('Reject Me Cuts');
    const events = spyEvents();
    const reason = 'Photos do not show a real shop';
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/reject`, { reason }, events);
    expect(res.status).toBe(200);
    expect((res.body as AdminShopDetail).rejectReason).toBe(reason);
    expect(events.rejected).toHaveBeenCalledWith({ id: s.shop.id, reason });
    const [log] = await logsFor(s.shop.id);
    expect(log?.details).toMatchObject({ from: 'pending', to: 'rejected', reason });
  });

  it('suspend hides the shop from its public profile and keeps bookings', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Suspend Me Cuts', city: CITY });
    const bookingId = await insertTestBooking({
      shopId: s.shop.id,
      staffId: s.ownerStaffId,
      serviceId: s.serviceIds[0]!,
      start: pkt('2031-05-01', '11:00'),
      status: 'confirmed',
    });
    const events = spyEvents();
    const res = await post(
      `/api/v1/admin/shops/${s.shop.id}/suspend`,
      { reason: 'Many reports of no-shows' },
      events,
    );
    expect(res.status).toBe(200);
    expect((res.body as AdminShopDetail).bookingStats.upcomingActive).toBe(1);
    expect(events.suspended).toHaveBeenCalledWith({
      id: s.shop.id,
      reason: 'Many reports of no-shows',
    });
    const profile = await request(testApp()).get(`/api/v1/shops/${s.shop.slug}`);
    expect(profile.status).toBe(404);
    const [booking] = await db
      .select({ status: bookings.status })
      .from(bookings)
      .where(eq(bookings.id, bookingId));
    expect(booking?.status).toBe('confirmed');
  });

  it('reactivate makes it public again', async () => {
    const s = await createPublicShop(PREFIX, {
      name: 'Back Again Cuts',
      city: CITY,
      status: 'suspended',
    });
    const events = spyEvents();
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/reactivate`, {}, events);
    expect(res.status).toBe(200);
    expect(events.reactivated).toHaveBeenCalledWith({ id: s.shop.id });
    const profile = await request(testApp()).get(`/api/v1/shops/${s.shop.slug}`);
    expect(profile.status).toBe(200);
  });

  it('approve a draft → 409 SHOP_NOT_SUBMITTED', async () => {
    const owner = await createTestUser(PREFIX, 'barber');
    const draft = await createShopFor(owner, { name: 'Draft Cuts' });
    const res = await post(`/api/v1/admin/shops/${draft.id}/approve`);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('SHOP_NOT_SUBMITTED');
    expect(await logsFor(draft.id)).toHaveLength(0);
  });

  it('approve an approved shop → 409 INVALID_SHOP_STATUS with current', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Already Live Cuts', city: CITY });
    const events = spyEvents();
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/approve`, {}, events);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVALID_SHOP_STATUS');
    expect(detailsOf(res)).toEqual({ current: 'approved' });
    expect(events.approved).not.toHaveBeenCalled();
  });

  it('parallel approve → one 200, one 409, one log row', async () => {
    const s = await pendingShop('Race Cuts');
    const [a, b] = await Promise.all([
      post(`/api/v1/admin/shops/${s.shop.id}/approve`),
      post(`/api/v1/admin/shops/${s.shop.id}/approve`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await logsFor(s.shop.id)).toHaveLength(1);
  });

  it('failing shopEvents still returns 200', async () => {
    const s = await pendingShop('Mail Down Cuts');
    const events = spyEvents();
    events.approved.mockRejectedValueOnce(new Error('smtp down'));
    const res = await post(`/api/v1/admin/shops/${s.shop.id}/approve`, {}, events);
    expect(res.status).toBe(200);
  });

  it('unknown id → 404 SHOP_NOT_FOUND', async () => {
    const id = randomUUID();
    const detail = await request(testApp())
      .get(`/api/v1/admin/shops/${id}`)
      .set('Cookie', admin.cookie);
    expect(detail.status).toBe(404);
    expect(codeOf(detail)).toBe('SHOP_NOT_FOUND');
    const act = await post(`/api/v1/admin/shops/${id}/reactivate`);
    expect(codeOf(act)).toBe('SHOP_NOT_FOUND');
  });
});
