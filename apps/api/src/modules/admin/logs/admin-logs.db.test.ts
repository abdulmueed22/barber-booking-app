import { randomUUID } from 'node:crypto';
import type { AdminLogList } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs } from '../../../db/schema';
import { pkt } from '../../../test/bookings';
import { runDbTests } from '../../../test/db';
import { testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';

const PREFIX = 'test+admin-logs-';

let admin: TestUser;
let other: TestUser;
const shopId = randomUUID();
const userId = randomUUID();

const get = async (query: Record<string, string>) => {
  const res = await request(testApp())
    .get('/api/v1/admin/logs')
    .query(query)
    .set('Cookie', admin.cookie);
  return res;
};
const actionsOf = (res: request.Response) => (res.body as AdminLogList).data.map((l) => l.action);

describe.skipIf(!runDbTests)('admin activity log (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Log Admin');
    other = await createTestUser(PREFIX, 'admin', 'Other Admin');
    await db.insert(adminLogs).values([
      {
        adminId: admin.id,
        action: 'shop.approve',
        targetType: 'shop',
        targetId: shopId,
        details: { label: 'Fade Studio', from: 'pending', to: 'approved' },
        createdAt: pkt('2032-07-01', '00:05'),
      },
      {
        adminId: admin.id,
        action: 'user.deactivate',
        targetType: 'user',
        targetId: userId,
        details: { label: 'spam@example.com', reason: 'Spam' },
        createdAt: pkt('2032-07-02', '23:55'),
      },
      {
        adminId: admin.id,
        action: 'city.create',
        targetType: 'city',
        targetId: randomUUID(),
        details: { label: 'Multan' },
        createdAt: pkt('2032-07-03', '10:00'),
      },
      {
        adminId: other.id,
        action: 'shop.suspend',
        targetType: 'shop',
        targetId: shopId,
        details: { label: 'Fade Studio', reason: 'Reports' },
        createdAt: pkt('2032-07-04', '10:00'),
      },
    ]);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('newest first, filtered by admin', async () => {
    const res = await get({ adminId: admin.id });
    expect(res.status).toBe(200);
    expect(actionsOf(res)).toEqual(['city.create', 'user.deactivate', 'shop.approve']);
    const first = (res.body as AdminLogList).data[2]!;
    expect(first).toMatchObject({
      actionLabel: 'Approved shop',
      label: 'Fade Studio',
      details: { from: 'pending', to: 'approved' },
      admin: { id: admin.id, name: 'Log Admin', email: admin.email },
    });
  });

  it('filters by action, target and inclusive Karachi date range', async () => {
    expect(actionsOf(await get({ adminId: admin.id, action: 'user.deactivate' }))).toEqual([
      'user.deactivate',
    ]);
    expect(actionsOf(await get({ targetType: 'shop', targetId: shopId }))).toEqual([
      'shop.suspend',
      'shop.approve',
    ]);
    expect(
      actionsOf(await get({ adminId: admin.id, from: '2032-07-01', to: '2032-07-02' })),
    ).toEqual(['user.deactivate', 'shop.approve']);
  });

  it('targetHref points at the admin page of each target type', async () => {
    const res = await get({ adminId: admin.id });
    const hrefs = Object.fromEntries(
      (res.body as AdminLogList).data.map((l) => [l.targetType, l.targetHref]),
    );
    expect(hrefs).toEqual({
      shop: `/admin/shops/${shopId}`,
      user: `/admin/users/${userId}`,
      city: '/admin/categories',
    });
  });

  it('invalid action or reversed dates → 400', async () => {
    expect((await get({ action: 'shop.delete' })).status).toBe(400);
    expect((await get({ from: '2032-07-02', to: '2032-07-01' })).status).toBe(400);
  });
});
