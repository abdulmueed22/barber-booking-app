import { randomUUID } from 'node:crypto';
import type { BookingDetail, BookingStatus } from '@barber/shared';
import { desc, eq } from 'drizzle-orm';
import type { Logger } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { notifications, shops, users } from '../../db/schema';
import { MemoryEmailSender, type EmailMessage, type EmailSender } from '../../lib/email';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { insertTestReview } from '../../test/reviews';
import { createPublicShop, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { findBooking } from '../bookings/repository';
import { toDetail } from '../bookings/service';
import { createNotifier } from './notifier';

const PREFIX = 'test+notifier-';
const APP_URL = 'http://localhost:3000';
const CITY = `Notiville ${randomUUID().slice(0, 8)}`;

function fakeLogger() {
  const error = vi.fn();
  const warn = vi.fn();
  return { logger: { error, warn, info: vi.fn() } as unknown as Logger, error, warn };
}

let shop: PublicShopFixture;
let barber: TestUser;
let customer: TestUser;
let day = 0;

/** A booking straight in the DB, loaded back as the `BookingDetail` the services emit. */
async function bookingDetail(
  status: BookingStatus = 'confirmed',
  options: {
    customerId?: string;
    cancel?: { reason: string; by: 'customer' | 'barber' | 'admin' };
  } = {},
): Promise<BookingDetail> {
  day += 1;
  const id = await insertTestBooking({
    shopId: shop.shop.id,
    staffId: shop.ownerStaffId,
    serviceId: shop.serviceIds[0]!,
    start: pkt(`2031-03-${String(day).padStart(2, '0')}`, '11:00'),
    customerId: options.customerId ?? customer.id,
    status,
    ...(options.cancel ? { cancel: options.cancel } : {}),
  });
  const row = await findBooking(db, id);
  return toDetail(row!, new Date('2031-01-01T00:00:00Z'));
}

function setup(email: EmailSender = new MemoryEmailSender()) {
  const log = fakeLogger();
  const notifier = createNotifier({ db, email, appUrl: APP_URL, logger: log.logger });
  return { notifier, ...log };
}

const to = (sent: EmailMessage[], address: string) => sent.filter((m) => m.to === address);

describe.skipIf(!runDbTests)('notifier emails (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Notify <Cuts> & Co', city: CITY });
    barber = shop.user;
    customer = await createTestUser(PREFIX, 'customer', 'Sara Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  let sender: MemoryEmailSender;
  beforeEach(() => {
    sender = new MemoryEmailSender();
  });

  it('created at auto-confirm shop emails customer "confirmed" and barber', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.created(await bookingDetail('confirmed'));
    await notifier.drain();

    expect(sender.sent).toHaveLength(2);
    const [mine] = to(sender.sent, customer.email);
    const [theirs] = to(sender.sent, barber.email);
    expect(mine?.subject).toMatch(/^Booking confirmed at/);
    expect(mine?.text).toContain(`${APP_URL}/account/bookings`);
    expect(theirs?.subject).toMatch(/^New booking: Sara Customer/);
    expect(theirs?.text).toContain(`${APP_URL}/barber/bookings`);
  });

  it('created at manual shop emails "request received" and "please confirm"', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.created(await bookingDetail('pending'));
    await notifier.drain();

    expect(to(sender.sent, customer.email)[0]?.subject).toMatch(/^Booking request received/);
    expect(to(sender.sent, barber.email)[0]?.subject).toMatch(/please confirm/);
  });

  it('barber emails name the customer only, never their email', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.created(await bookingDetail('confirmed'));
    await notifier.drain();

    const [theirs] = to(sender.sent, barber.email);
    expect(theirs?.text).toContain('Sara Customer');
    expect(theirs?.text).not.toContain(customer.email);
    expect(theirs?.html).not.toContain(customer.email);
  });

  it('confirmed emails only the customer', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.confirmed(await bookingDetail('confirmed'));
    await notifier.drain();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(customer.email);
    expect(sender.sent[0]?.subject).toMatch(/^Booking confirmed/);
  });

  it('rescheduled emails both', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.rescheduled(await bookingDetail('pending'));
    await notifier.drain();

    expect(to(sender.sent, customer.email)[0]?.text).toContain('awaiting confirmation');
    expect(to(sender.sent, barber.email)[0]?.subject).toMatch(/^Booking moved/);
  });

  it('customer cancel emails both', async () => {
    const { notifier } = setup(sender);
    const detail = await bookingDetail('cancelled', { cancel: { reason: 'Busy', by: 'customer' } });
    await notifier.bookingEvents.cancelled(detail);
    await notifier.drain();

    expect(to(sender.sent, customer.email)[0]?.subject).toMatch(/^You cancelled/);
    expect(to(sender.sent, barber.email)[0]?.subject).toMatch(/^Booking cancelled by customer/);
  });

  it('barber cancel emails only the customer with the reason', async () => {
    const { notifier } = setup(sender);
    const detail = await bookingDetail('cancelled', {
      cancel: { reason: 'Shop <closed> & flooded', by: 'barber' },
    });
    await notifier.bookingEvents.cancelled(detail);
    await notifier.drain();

    expect(sender.sent).toHaveLength(1);
    const [mine] = sender.sent;
    expect(mine?.to).toBe(customer.email);
    expect(mine?.subject).toMatch(/was cancelled/);
    expect(mine?.text).toContain('Reason: Shop <closed> & flooded');
    expect(mine?.html).toContain('Shop &lt;closed&gt; &amp; flooded');
  });

  it('admin cancel emails both parties with the reason', async () => {
    const { notifier } = setup(sender);
    const detail = await bookingDetail('cancelled', { cancel: { reason: 'Policy', by: 'admin' } });
    await notifier.bookingEvents.cancelled(detail);
    await notifier.drain();

    expect(sender.sent).toHaveLength(2);
    expect(to(sender.sent, barber.email)[0]?.text).toContain('Reason: Policy');
  });

  it('shop name with HTML is escaped', async () => {
    const { notifier } = setup(sender);
    await notifier.bookingEvents.confirmed(await bookingDetail('confirmed'));
    await notifier.drain();

    expect(sender.sent[0]?.html).toContain('Notify &lt;Cuts&gt; &amp; Co');
    expect(sender.sent[0]?.html).not.toContain('<Cuts>');
  });

  it('inactive customer gets nothing', async () => {
    const inactive = await createTestUser(PREFIX, 'customer', 'Gone Customer');
    await db.update(users).set({ isActive: false }).where(eq(users.id, inactive.id));
    const { notifier } = setup(sender);
    await notifier.bookingEvents.created(
      await bookingDetail('confirmed', { customerId: inactive.id }),
    );
    await notifier.drain();

    expect(to(sender.sent, inactive.email)).toHaveLength(0);
    expect(to(sender.sent, barber.email)).toHaveLength(1);
  });

  it('a failing sender is logged and other sends continue', async () => {
    const sentTo: string[] = [];
    const flaky: EmailSender = {
      send(message) {
        if (message.to === customer.email) return Promise.reject(new Error('smtp down'));
        sentTo.push(message.to);
        return Promise.resolve();
      },
    };
    const { notifier, error } = setup(flaky);
    const detail = await bookingDetail('confirmed');
    await notifier.bookingEvents.created(detail);
    await notifier.drain();

    expect(sentTo).toEqual([barber.email]);
    expect(error).toHaveBeenCalledWith(
      { event: 'booking_created', bookingId: detail.id, err: 'Error' },
      'notification_failed',
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain(customer.email);
  });

  it('a booking deleted before the job runs is skipped', async () => {
    const { notifier, warn } = setup(sender);
    const detail = await bookingDetail('confirmed');
    await notifier.bookingEvents.created({ ...detail, id: randomUUID() });
    await notifier.drain();

    expect(sender.sent).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'booking_created' }),
      'notification_skipped',
    );
  });

  it('handler returns before the sender resolves', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent: string[] = [];
    const slow: EmailSender = {
      async send(message) {
        await gate;
        sent.push(message.to);
      },
    };
    const { notifier } = setup(slow);

    await notifier.bookingEvents.confirmed(await bookingDetail('confirmed'));
    expect(sent).toHaveLength(0);

    release();
    await notifier.drain();
    expect(sent).toEqual([customer.email]);
  });

  it('shop approved emails the owner', async () => {
    const { notifier } = setup(sender);
    await notifier.shopEvents.approved({ id: shop.shop.id });
    await notifier.drain();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(barber.email);
    expect(sender.sent[0]?.subject).toMatch(/is live/);
    expect(sender.sent[0]?.text).toContain(`${APP_URL}/barber/shop`);
  });

  it('shop rejected includes the reason', async () => {
    await db
      .update(shops)
      .set({ rejectReason: 'Add a real <photo>' })
      .where(eq(shops.id, shop.shop.id));
    const { notifier } = setup(sender);
    await notifier.shopEvents.rejected({ id: shop.shop.id, reason: 'Add a real <photo>' });
    await notifier.drain();

    expect(sender.sent[0]?.subject).toMatch(/needs changes/);
    expect(sender.sent[0]?.text).toContain('Reason: Add a real <photo>');
    expect(sender.sent[0]?.html).toContain('Add a real &lt;photo&gt;');
  });

  it('shop suspended emails the owner with the reason', async () => {
    const { notifier } = setup(sender);
    await notifier.shopEvents.suspended({ id: shop.shop.id, reason: 'Fake reviews reported' });
    await notifier.drain();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(barber.email);
    expect(sender.sent[0]?.subject).toMatch(/suspended/);
    expect(sender.sent[0]?.text).toContain('Reason: Fake reviews reported');
    const [bell] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, barber.id))
      .orderBy(desc(notifications.createdAt))
      .limit(1);
    expect(bell).toMatchObject({ type: 'shop_suspended', body: 'Fake reviews reported' });
  });

  it('shop reactivated emails the owner', async () => {
    const { notifier } = setup(sender);
    await notifier.shopEvents.reactivated({ id: shop.shop.id });
    await notifier.drain();

    expect(sender.sent[0]?.to).toBe(barber.email);
    expect(sender.sent[0]?.subject).toMatch(/live again/);
    const [bell] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, barber.id))
      .orderBy(desc(notifications.createdAt))
      .limit(1);
    expect(bell).toMatchObject({ type: 'shop_reactivated', link: '/barber/shop' });
  });

  describe('bell rows (task 8.3)', () => {
    /** A fresh shop and customer per test, so row counts never mix between tests. */
    async function fresh() {
      const s = await createPublicShop(PREFIX, { name: 'Bell Cuts', city: CITY });
      const c = await createTestUser(PREFIX, 'customer', 'Bell Customer');
      return { s, c };
    }

    async function detailFor(
      s: PublicShopFixture,
      customerId: string,
      status: BookingStatus,
      cancel?: { reason: string; by: 'customer' | 'barber' | 'admin' },
    ): Promise<BookingDetail> {
      day += 1;
      const id = await insertTestBooking({
        shopId: s.shop.id,
        staffId: s.ownerStaffId,
        serviceId: s.serviceIds[0]!,
        start: pkt(`2031-04-${String(day % 28 || 28).padStart(2, '0')}`, `${10 + (day % 8)}:00`),
        customerId,
        status,
        ...(cancel ? { cancel } : {}),
      });
      return toDetail((await findBooking(db, id))!, new Date('2031-01-01T00:00:00Z'));
    }

    const rowsOf = (userId: string) =>
      db
        .select({
          type: notifications.type,
          title: notifications.title,
          body: notifications.body,
          link: notifications.link,
        })
        .from(notifications)
        .where(eq(notifications.userId, userId));

    it('created → one row for the barber only', async () => {
      const { s, c } = await fresh();
      const { notifier } = setup(sender);
      await notifier.bookingEvents.created(await detailFor(s, c.id, 'pending'));
      await notifier.drain();

      const barberRows = await rowsOf(s.user.id);
      expect(barberRows).toHaveLength(1);
      expect(barberRows[0]).toMatchObject({
        type: 'booking_created',
        title: 'New booking request',
        link: '/barber/bookings',
      });
      expect(barberRows[0]?.body).toMatch(/^Bell Customer · Haircut · /);
      expect(await rowsOf(c.id)).toHaveLength(0);
    });

    it('confirmed → one row for the customer only', async () => {
      const { s, c } = await fresh();
      const { notifier } = setup(sender);
      await notifier.bookingEvents.confirmed(await detailFor(s, c.id, 'confirmed'));
      await notifier.drain();

      expect(await rowsOf(c.id)).toEqual([
        expect.objectContaining({
          type: 'booking_confirmed',
          title: 'Booking confirmed',
          link: '/account/bookings',
        }),
      ]);
      expect(await rowsOf(s.user.id)).toHaveLength(0);
    });

    it('rescheduled → one row for the barber', async () => {
      const { s, c } = await fresh();
      const { notifier } = setup(sender);
      await notifier.bookingEvents.rescheduled(await detailFor(s, c.id, 'confirmed'));
      await notifier.drain();

      const [only] = await rowsOf(s.user.id);
      expect(only).toMatchObject({ type: 'booking_rescheduled', title: 'Booking moved' });
      expect(only?.body).toMatch(/new time/);
      expect(await rowsOf(c.id)).toHaveLength(0);
    });

    it('customer cancel → barber row; barber cancel → customer row with reason', async () => {
      const { s, c } = await fresh();
      const { notifier } = setup(sender);
      await notifier.bookingEvents.cancelled(
        await detailFor(s, c.id, 'cancelled', { reason: 'Busy', by: 'customer' }),
      );
      await notifier.bookingEvents.cancelled(
        await detailFor(s, c.id, 'cancelled', { reason: 'Shop closed', by: 'barber' }),
      );
      await notifier.drain();

      const [barberRow] = await rowsOf(s.user.id);
      expect(barberRow).toMatchObject({ type: 'booking_cancelled', link: '/barber/bookings' });
      expect(barberRow?.body).toMatch(/^Bell Customer · /);
      const customerRows = await rowsOf(c.id);
      expect(customerRows).toHaveLength(1);
      expect(customerRows[0]).toMatchObject({
        type: 'booking_cancelled',
        link: '/account/bookings',
      });
      expect(customerRows[0]?.body).toContain('Reason: Shop closed');
    });

    it('review created → barber row with the comment; replied → customer row', async () => {
      const { s, c } = await fresh();
      const reviewId = await insertTestReview(s, c.id, {
        rating: 4,
        comment: `${'Great fade. '.repeat(15)}end`,
      });
      const { notifier } = setup(sender);
      await notifier.reviewEvents.created({ id: reviewId, shopId: s.shop.id, rating: 4 });
      await notifier.reviewEvents.replied({ id: reviewId, shopId: s.shop.id, rating: 4 });
      await notifier.drain();

      const [barberRow] = await rowsOf(s.user.id);
      expect(barberRow).toMatchObject({
        type: 'review_created',
        title: 'New 4-star review',
        link: '/barber/reviews',
      });
      expect(barberRow?.body?.length).toBeLessThanOrEqual(120);
      expect(await rowsOf(c.id)).toEqual([
        {
          type: 'review_replied',
          title: 'Bell Cuts replied to your review',
          body: null,
          link: '/account/reviews',
        },
      ]);
      expect(sender.sent).toHaveLength(0); // reviews never email
    });

    it('a hidden review creates no row', async () => {
      const { s, c } = await fresh();
      const reviewId = await insertTestReview(s, c.id, { rating: 1, isHidden: true });
      const { notifier } = setup(sender);
      await notifier.reviewEvents.created({ id: reviewId, shopId: s.shop.id, rating: 1 });
      await notifier.drain();

      expect(await rowsOf(s.user.id)).toHaveLength(0);
    });

    it('shop approved and rejected → owner rows', async () => {
      const { s } = await fresh();
      const { notifier } = setup(sender);
      await notifier.shopEvents.approved({ id: s.shop.id });
      await notifier.shopEvents.rejected({ id: s.shop.id, reason: 'Add photos' });
      await notifier.drain();

      const rows = await rowsOf(s.user.id);
      expect(rows).toEqual(
        expect.arrayContaining([
          { type: 'shop_approved', title: 'Your shop is live', body: null, link: '/barber/shop' },
          {
            type: 'shop_rejected',
            title: 'Your shop needs changes',
            body: 'Add photos',
            link: '/barber/shop',
          },
        ]),
      );
    });

    it('inactive users get no row', async () => {
      const { s, c } = await fresh();
      await db.update(users).set({ isActive: false }).where(eq(users.id, c.id));
      const { notifier } = setup(sender);
      await notifier.bookingEvents.confirmed(await detailFor(s, c.id, 'confirmed'));
      await notifier.drain();

      expect(await rowsOf(c.id)).toHaveLength(0);
    });
  });
});
