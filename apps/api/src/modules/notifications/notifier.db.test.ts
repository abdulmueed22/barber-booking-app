import { randomUUID } from 'node:crypto';
import type { BookingDetail, BookingStatus } from '@barber/shared';
import { eq } from 'drizzle-orm';
import type { Logger } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { shops, users } from '../../db/schema';
import { MemoryEmailSender, type EmailMessage, type EmailSender } from '../../lib/email';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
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
});
