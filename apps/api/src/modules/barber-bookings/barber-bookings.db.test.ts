import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BarberBooking, BarberCalendar, Paginated } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { staff, staffServices, timeOff, users } from '../../db/schema';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+barberlist-';
const CITY = `Barberlist ${randomUUID().slice(0, 8)}`;
// 2030-01-07 is a Monday.
const MON = '2030-01-07';
const TUE = '2030-01-08';
const WED = '2030-01-09';
const THU = '2030-01-10';
const NOW = pkt('2030-01-06', '08:00');

const app = () => testApp({ now: () => NOW });
const get = (user: TestUser, path: string) =>
  request(app()).get(`/api/v1/barber${path}`).set('Cookie', user.cookie);
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const listOf = (res: request.Response) => res.body as Paginated<BarberBooking>;

let shopA: PublicShopFixture;
let shopB: PublicShopFixture;
let secondStaffId: string;
let inactiveStaffId: string;
let zara: TestUser;
let ali: TestUser;
const ids: Record<string, string> = {};

describe.skipIf(!runDbTests)('GET /barber/bookings and calendar (real database)', () => {
  beforeAll(async () => {
    shopA = await createPublicShop(PREFIX, { name: 'List Cuts', city: CITY });
    shopB = await createPublicShop(PREFIX, { name: 'Other Cuts', city: CITY });
    zara = await createTestUser(PREFIX, 'customer', 'Zara Qureshi');
    ali = await createTestUser(PREFIX, 'customer', 'Ali Raza');
    await db.update(users).set({ phone: '03119998877' }).where(eq(users.id, zara.id));

    const [second] = await db
      .insert(staff)
      .values({ shopId: shopA.shop.id, name: 'Bilal' })
      .returning({ id: staff.id });
    secondStaffId = second!.id;
    const [inactive] = await db
      .insert(staff)
      .values({ shopId: shopA.shop.id, name: 'Old Barber', isActive: false })
      .returning({ id: staff.id });
    inactiveStaffId = inactive!.id;
    await db.insert(staffServices).values([
      { staffId: secondStaffId, serviceId: shopA.serviceIds[0]! },
      { staffId: inactiveStaffId, serviceId: shopA.serviceIds[0]! },
    ]);

    const base = { shopId: shopA.shop.id, serviceId: shopA.serviceIds[0]! };
    const owner = shopA.ownerStaffId;
    ids.monZara = await insertTestBooking({
      ...base,
      staffId: owner,
      start: pkt(MON, '10:00'),
      customerId: zara.id,
    });
    ids.monAli = await insertTestBooking({
      ...base,
      staffId: secondStaffId,
      start: pkt(MON, '11:00'),
      customerId: ali.id,
      status: 'pending',
    });
    ids.monWalkIn = await insertTestBooking({
      ...base,
      staffId: owner,
      start: pkt(MON, '12:00'),
      walkInName: 'Walk Inman',
    });
    ids.monPercent = await insertTestBooking({
      ...base,
      staffId: owner,
      start: pkt(MON, '13:00'),
      walkInName: '50% off',
    });
    ids.tueCancelled = await insertTestBooking({
      ...base,
      staffId: owner,
      start: pkt(TUE, '10:00'),
      customerId: zara.id,
      status: 'cancelled',
      cancel: { reason: 'Sick', by: 'customer' },
    });
    // 00:30 in Karachi on Wednesday is still Tuesday in UTC.
    ids.wedEarly = await insertTestBooking({
      ...base,
      staffId: owner,
      start: pkt(WED, '00:30'),
      customerId: ali.id,
    });
    ids.thuInactive = await insertTestBooking({
      ...base,
      staffId: inactiveStaffId,
      start: pkt(THU, '10:00'),
      customerId: ali.id,
      status: 'completed',
    });
    ids.otherShop = await insertTestBooking({
      shopId: shopB.shop.id,
      serviceId: shopB.serviceIds[0]!,
      staffId: shopB.ownerStaffId,
      start: pkt(MON, '10:00'),
      customerId: zara.id,
    });
    await db.insert(timeOff).values({
      shopId: shopA.shop.id,
      staffId: null,
      startsAt: pkt(MON, '15:00'),
      endsAt: pkt(MON, '16:00'),
      reason: 'Staff meeting',
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('lists only own shop bookings, ascending by default', async () => {
    const res = await get(shopA.user, '/bookings');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const { data, meta } = listOf(res);
    expect(data.map((b) => b.id)).toEqual([
      ids.monZara,
      ids.monAli,
      ids.monWalkIn,
      ids.monPercent,
      ids.tueCancelled,
      ids.wedEarly,
      ids.thuInactive,
    ]);
    expect(meta).toEqual({ page: 1, limit: 20, total: 7 });
    expect(data.map((b) => b.id)).not.toContain(ids.otherShop);
  });

  it('returns customer contact, walk-in fields and actions', async () => {
    const { data } = listOf(await get(shopA.user, `/bookings?from=${MON}&to=${MON}`));
    const zaraRow = data.find((b) => b.id === ids.monZara)!;
    expect(zaraRow).toMatchObject({
      status: 'confirmed',
      customer: { name: 'Zara Qureshi', phone: '03119998877', email: zara.email },
      isWalkIn: false,
      walkInName: null,
      staff: { id: shopA.ownerStaffId },
      services: [{ name: 'Haircut', price: 800, durationMin: 30 }],
      actions: ['cancel'],
    });
    const walkIn = data.find((b) => b.id === ids.monWalkIn)!;
    expect(walkIn).toMatchObject({ customer: null, isWalkIn: true, walkInName: 'Walk Inman' });
    expect(data.find((b) => b.id === ids.monAli)!.actions).toEqual(['confirm', 'cancel']);
  });

  it('filters by from and to in the shop time zone', async () => {
    const wed = listOf(await get(shopA.user, `/bookings?from=${WED}&to=${WED}`)).data;
    expect(wed.map((b) => b.id)).toEqual([ids.wedEarly]);
    const tue = listOf(await get(shopA.user, `/bookings?from=${TUE}&to=${TUE}`)).data;
    expect(tue.map((b) => b.id)).toEqual([ids.tueCancelled]);
  });

  it('filters by several statuses', async () => {
    const { data } = listOf(await get(shopA.user, '/bookings?status=pending,cancelled'));
    expect(data.map((b) => b.id).sort()).toEqual([ids.monAli, ids.tueCancelled].sort());
  });

  it('filters by staff', async () => {
    const { data } = listOf(await get(shopA.user, `/bookings?staffId=${secondStaffId}`));
    expect(data.map((b) => b.id)).toEqual([ids.monAli]);
  });

  it('q matches customer name, email, phone and walk-in name', async () => {
    const find = async (q: string) =>
      listOf(await get(shopA.user, `/bookings?q=${encodeURIComponent(q)}`)).data.map((b) => b.id);
    expect(await find('qureshi')).toEqual([ids.monZara, ids.tueCancelled]);
    expect(await find(zara.email.slice(0, 20))).toEqual([ids.monZara, ids.tueCancelled]);
    expect(await find('9998877')).toEqual([ids.monZara, ids.tueCancelled]);
    expect(await find('inman')).toEqual([ids.monWalkIn]);
  });

  it('q escapes LIKE wildcards', async () => {
    const { data } = listOf(await get(shopA.user, `/bookings?q=${encodeURIComponent('50%')}`));
    expect(data.map((b) => b.id)).toEqual([ids.monPercent]);
    const underscore = listOf(await get(shopA.user, `/bookings?q=${encodeURIComponent('__')}`));
    expect(underscore.data).toEqual([]);
  });

  it('sorts descending', async () => {
    const { data } = listOf(await get(shopA.user, '/bookings?sort=-starts_at'));
    expect(data[0]!.id).toBe(ids.thuInactive);
    expect(data.at(-1)!.id).toBe(ids.monZara);
  });

  it('paginates with total', async () => {
    const page2 = listOf(await get(shopA.user, '/bookings?limit=3&page=2'));
    expect(page2.meta).toEqual({ page: 2, limit: 3, total: 7 });
    expect(page2.data.map((b) => b.id)).toEqual([ids.monPercent, ids.tueCancelled, ids.wedEarly]);
  });

  it('400 for bad filters', async () => {
    for (const query of [`from=${TUE}&to=${MON}`, 'status=done', 'q=a', 'limit=51', 'foo=1']) {
      const res = await get(shopA.user, `/bookings?${query}`);
      expect({ query, status: res.status }).toEqual({ query, status: 400 });
      expect(codeOf(res)).toBe('VALIDATION_ERROR');
    }
  });

  it('400 for a bad calendar date or view', async () => {
    for (const query of [
      'date=2030-13-01',
      'date=nope',
      `date=${MON}&view=month`,
      '',
      `date=${MON}&x=1`,
    ]) {
      const res = await get(shopA.user, `/bookings/calendar?${query}`);
      expect({ query, status: res.status }).toEqual({ query, status: 400 });
      expect(codeOf(res)).toBe('VALIDATION_ERROR');
    }
  });

  it('calendar day returns hours, staff, time off and bookings of that day', async () => {
    const res = await get(shopA.user, `/bookings/calendar?date=${MON}`);
    expect(res.status).toBe(200);
    const cal = res.body as BarberCalendar;
    expect(cal).toMatchObject({
      timezone: 'Asia/Karachi',
      view: 'day',
      from: MON,
      to: MON,
      days: [{ date: MON, isClosed: false, opensAt: '10:00', closesAt: '20:00' }],
    });
    expect(cal.staff.map((s) => s.name)).toEqual([expect.any(String), 'Bilal']);
    expect(cal.staff.map((s) => s.id)).not.toContain(inactiveStaffId);
    expect(cal.timeOff).toEqual([
      expect.objectContaining({ staffId: null, reason: 'Staff meeting' }),
    ]);
    expect(cal.bookings.map((b) => b.id)).toEqual([
      ids.monZara,
      ids.monAli,
      ids.monWalkIn,
      ids.monPercent,
    ]);
  });

  it('calendar week starts on Monday and includes an inactive staff member with a booking', async () => {
    const cal = (await get(shopA.user, `/bookings/calendar?date=${WED}&view=week`))
      .body as BarberCalendar;
    expect(cal.from).toBe(MON);
    expect(cal.to).toBe('2030-01-13');
    expect(cal.days).toHaveLength(7);
    expect(cal.days[6]).toEqual({
      date: '2030-01-13',
      isClosed: true,
      opensAt: null,
      closesAt: null,
    });
    expect(cal.bookings).toHaveLength(7);
    expect(cal.staff.find((s) => s.id === inactiveStaffId)).toMatchObject({ isActive: false });
  });

  it('get returns one own booking', async () => {
    const res = await get(shopA.user, `/bookings/${ids.monZara}`);
    expect(res.status).toBe(200);
    expect((res.body as BarberBooking).id).toBe(ids.monZara);
  });

  it('never returns password_hash or customer_id', async () => {
    const res = await get(shopA.user, '/bookings');
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('password_hash');
    expect(text).not.toContain('customerId');
    expect(text).not.toContain(zara.id);
  });

  it('404 NO_SHOP for a barber without a shop', async () => {
    const shopless = await createTestUser(PREFIX, 'barber');
    const res = await get(shopless, '/bookings');
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('NO_SHOP');
  });
});
