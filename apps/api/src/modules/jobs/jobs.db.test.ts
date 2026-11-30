import { randomUUID } from 'node:crypto';
import type { ApiErrorBody } from '@barber/shared';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings } from '../../db/schema';
import { MemoryEmailSender, type EmailSender } from '../../lib/email';
import { insertTestBooking } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { moveBooking } from '../bookings/repository';
import { logger } from '../../lib/logger';
import { createReminderService } from './reminders-service';

const PREFIX = 'test+jobs-';
const SECRET = 'jobs-test-secret-0123456789';
const CITY = `Jobville ${randomUUID().slice(0, 8)}`;
const HOUR = 60 * 60_000;
const MIN = 60_000;

let shop: PublicShopFixture;
let customer: TestUser;
/** Each test gets its own far-future day, so the claim query only ever sees that test's bookings. */
let dayIndex = 0;
function freshNow(): Date {
  dayIndex += 3;
  return new Date(Date.UTC(2033, 0, 1 + dayIndex, 6, 0, 0));
}

type RunResult = { sent24h: number; sent1h: number; failed: number };

function run(now: Date, email: EmailSender = new MemoryEmailSender()) {
  return request(testApp({ now: () => now, emailSender: email, cronSecret: SECRET }))
    .post('/api/v1/jobs/reminders')
    .set('x-cron-secret', SECRET);
}

async function book(
  start: Date,
  options: { status?: 'pending' | 'confirmed' | 'cancelled'; walkIn?: boolean } = {},
) {
  return insertTestBooking({
    shopId: shop.shop.id,
    staffId: shop.ownerStaffId,
    serviceId: shop.serviceIds[0]!,
    start,
    status: options.status ?? 'confirmed',
    customerId: options.walkIn ? null : customer.id,
    ...(options.status === 'cancelled' ? { cancel: { reason: 'x', by: 'customer' as const } } : {}),
  });
}

describe.skipIf(!runDbTests)('POST /jobs/reminders (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Reminder Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Reminded Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('401 without header', async () => {
    const res = await request(testApp({ cronSecret: SECRET })).post('/api/v1/jobs/reminders');
    expect(res.status).toBe(401);
    expect((res.body as ApiErrorBody).error.code).toBe('CRON_UNAUTHORIZED');
  });

  it('401 with wrong secret', async () => {
    const res = await request(testApp({ cronSecret: SECRET }))
      .post('/api/v1/jobs/reminders')
      .set('x-cron-secret', `${SECRET}x`);
    expect(res.status).toBe(401);
  });

  it('503 when CRON_SECRET is not configured', async () => {
    const res = await request(testApp({ cronSecret: null }))
      .post('/api/v1/jobs/reminders')
      .set('x-cron-secret', SECRET);
    expect(res.status).toBe(503);
    expect((res.body as ApiErrorBody).error.code).toBe('JOBS_DISABLED');
  });

  it('a customer cookie alone → 401', async () => {
    const res = await request(testApp({ cronSecret: SECRET }))
      .post('/api/v1/jobs/reminders')
      .set('Cookie', customer.cookie);
    expect(res.status).toBe(401);
  });

  it('sends the 24 h reminder once inside the window', async () => {
    const now = freshNow();
    const id = await book(new Date(now.getTime() + 10 * HOUR));
    const sender = new MemoryEmailSender();

    const res = await run(now, sender);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent24h: 1, sent1h: 0, failed: 0 });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(customer.email);
    // 06:00 UTC + 10 h = 9:00 PM the same Karachi day (Phase 8 review: shop-local day wording).
    expect(sender.sent[0]?.subject).toBe('Reminder: your booking today at 9:00 PM');
    expect(sender.sent[0]?.text).toContain('openstreetmap.org');
    const [row] = await db
      .select({ at: bookings.reminder24hSentAt })
      .from(bookings)
      .where(eq(bookings.id, id));
    expect(row?.at?.toISOString()).toBe(now.toISOString());
  });

  it('window edges: start exclusive, end inclusive', async () => {
    const now = freshNow();
    await book(new Date(now.getTime() + 24 * HOUR)); // inclusive end → reminded
    await book(new Date(now.getTime() + 24 * HOUR + 30 * MIN)); // outside
    await book(new Date(now.getTime() + 1 * HOUR)); // 24 h start is exclusive; it is the 1 h end (inclusive)

    const res = await run(now);

    expect(res.body).toEqual({ sent24h: 1, sent1h: 1, failed: 0 });
  });

  it('running twice sends each reminder once', async () => {
    const now = freshNow();
    await book(new Date(now.getTime() + 5 * HOUR));
    await book(new Date(now.getTime() + 30 * MIN));
    const sender = new MemoryEmailSender();

    const first = await run(now, sender);
    const second = await run(new Date(now.getTime() + 5 * MIN), sender);

    expect(first.body).toEqual({ sent24h: 1, sent1h: 1, failed: 0 });
    expect(second.body).toEqual({ sent24h: 0, sent1h: 0, failed: 0 });
    expect(sender.sent).toHaveLength(2);
  });

  it('two parallel runs send each reminder once', async () => {
    const now = freshNow();
    for (let i = 0; i < 3; i += 1) await book(new Date(now.getTime() + (4 + i) * HOUR));
    const sender = new MemoryEmailSender();

    const [a, b] = await Promise.all([run(now, sender), run(now, sender)]);

    const total = (a.body as RunResult).sent24h + (b.body as RunResult).sent24h;
    expect(total).toBe(3);
    expect(sender.sent).toHaveLength(3);
  });

  it('sends the 1 h reminder', async () => {
    const now = freshNow();
    await book(new Date(now.getTime() + 45 * MIN));
    const sender = new MemoryEmailSender();

    const res = await run(now, sender);

    expect(res.body).toEqual({ sent24h: 0, sent1h: 1, failed: 0 });
    expect(sender.sent[0]?.subject).toBe('Reminder: your booking in 1 hour');
  });

  it('skips pending, cancelled and walk-in bookings', async () => {
    const now = freshNow();
    await book(new Date(now.getTime() + 3 * HOUR), { status: 'pending' });
    await book(new Date(now.getTime() + 4 * HOUR), { status: 'cancelled' });
    await book(new Date(now.getTime() + 5 * HOUR), { walkIn: true });

    const res = await run(now);

    expect(res.body).toEqual({ sent24h: 0, sent1h: 0, failed: 0 });
  });

  it('skips a booking created inside the window', async () => {
    const now = freshNow();
    const start = new Date(now.getTime() + 10 * HOUR);
    const id = await book(start);
    // Booked 2 hours before the start: it already got a confirmation email.
    await db
      .update(bookings)
      .set({ createdAt: sql`${new Date(start.getTime() - 2 * HOUR).toISOString()}::timestamptz` })
      .where(eq(bookings.id, id));

    expect((await run(now)).body).toEqual({ sent24h: 0, sent1h: 0, failed: 0 });
    // It still gets the 1 h reminder, since it was made more than an hour ahead.
    expect((await run(new Date(start.getTime() - 30 * MIN))).body).toEqual({
      sent24h: 0,
      sent1h: 1,
      failed: 0,
    });
  });

  it('reschedule clears the stamps and the new time is reminded', async () => {
    const now = freshNow();
    const start = new Date(now.getTime() + 6 * HOUR);
    const id = await book(start);
    expect((await run(now)).body).toMatchObject({ sent24h: 1 });

    const moved = new Date(now.getTime() + 20 * HOUR);
    await moveBooking(db, id, {
      staffId: shop.ownerStaffId,
      startsAt: moved,
      endsAt: new Date(moved.getTime() + 30 * MIN),
      status: 'confirmed',
      at: now,
    });
    const [row] = await db
      .select({ d: bookings.reminder24hSentAt, h: bookings.reminder1hSentAt })
      .from(bookings)
      .where(eq(bookings.id, id));
    expect(row).toEqual({ d: null, h: null });

    expect((await run(new Date(now.getTime() + MIN))).body).toMatchObject({ sent24h: 1 });
  });

  it('a failing sender counts failed and does not retry', async () => {
    const now = freshNow();
    await book(new Date(now.getTime() + 8 * HOUR));
    const failing: EmailSender = { send: () => Promise.reject(new Error('provider down')) };

    const first = await run(now, failing);
    const sender = new MemoryEmailSender();
    const second = await run(new Date(now.getTime() + MIN), sender);

    expect(first.body).toEqual({ sent24h: 0, sent1h: 0, failed: 1 });
    expect(second.body).toEqual({ sent24h: 0, sent1h: 0, failed: 0 });
    expect(sender.sent).toHaveLength(0);
  });
  it('carry-over fix: a booking cancelled after its claim is skipped, not sent or failed', async () => {
    const now = freshNow();
    const id = await book(new Date(now.getTime() + 5 * HOUR), { status: 'cancelled' });
    const sender = new MemoryEmailSender();
    const service = createReminderService({
      db,
      email: sender,
      appUrl: 'http://localhost:3000',
      logger,
      now: () => now,
    });
    expect(await service.sendOne('24h', id, now)).toBe('skipped');
    expect(sender.sent).toHaveLength(0);
  });

  it('carry-over fix: a 24 h reminder for the next shop-local day says tomorrow', async () => {
    const now = freshNow(); // 06:00 UTC = 11:00 AM Karachi
    await book(new Date(now.getTime() + 20 * HOUR)); // 02:00 UTC next day = 7:00 AM Karachi
    const sender = new MemoryEmailSender();
    await run(now, sender);
    expect(sender.sent[0]?.subject).toBe('Reminder: your booking tomorrow at 7:00 AM');
  });
});
