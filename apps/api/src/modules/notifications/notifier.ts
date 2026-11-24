import type { BookingDetail } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { EmailSender, RenderedEmail } from '../../lib/email';
import type { BookingEvents } from '../bookings/events';
import type { ReviewEventPayload, ReviewEvents } from '../reviews/events';
import type { ShopEvents } from '../shops/events';
import * as repo from './repository';
import { bookingEmail, type BookingEmailKind } from './templates/booking';
import { shopApprovedEmail, shopRejectedEmail } from './templates/shop';

/**
 * Every notification side effect (spec 8 §4 "Shared contracts"). Each handler returns at once and queues one
 * background job (`setImmediate`) that loads recipients, then sends emails. `drain()` waits for queued jobs.
 */
export type Notifier = {
  bookingEvents: BookingEvents;
  reviewEvents: ReviewEvents;
  shopEvents: ShopEvents;
  /** Resolves when every queued job has settled (tests, graceful shutdown). */
  drain(): Promise<void>;
};

export type NotifierDeps = { db: Db; email: EmailSender; appUrl: string; logger: Logger };

/** What a job is about; logged on failure. Never an address or a body. */
type JobLabel = { event: string; bookingId?: string; reviewId?: string; shopId?: string };

const errorName = (error: unknown) => (error instanceof Error ? error.name : typeof error);

export function createNotifier({ db, email, appUrl, logger }: NotifierDeps): Notifier {
  const pending = new Set<Promise<void>>();

  function enqueue(label: JobLabel, job: () => Promise<void>): Promise<void> {
    const promise: Promise<void> = new Promise<void>((resolve) => setImmediate(resolve))
      .then(job)
      .catch((error: unknown) => {
        logger.error({ ...label, err: errorName(error) }, 'notification_failed');
      })
      .finally(() => {
        pending.delete(promise);
      });
    pending.add(promise);
    return Promise.resolve();
  }

  /** One recipient's email. A failure is logged and does not stop the other sends (spec 8.2 rule 5). */
  async function send(label: JobLabel, to: repo.Party, rendered: RenderedEmail): Promise<void> {
    if (!to.isActive) return;
    try {
      await email.send({ to: to.email, ...rendered });
    } catch (error) {
      logger.error({ ...label, err: errorName(error) }, 'notification_failed');
    }
  }

  // ---- Bookings ----

  type BookingPlan = { customer?: BookingEmailKind; barber?: BookingEmailKind };

  /** The spec's who-hears-what matrix for booking emails. */
  function bookingPlan(event: keyof BookingEvents, b: BookingDetail): BookingPlan {
    switch (event) {
      case 'created':
        return b.status === 'confirmed'
          ? { customer: 'customer_confirmed', barber: 'barber_new' }
          : { customer: 'customer_requested', barber: 'barber_new_request' };
      case 'confirmed':
        return { customer: 'customer_confirmed' };
      case 'rescheduled':
        return { customer: 'customer_moved', barber: 'barber_moved' };
      case 'cancelled':
        if (b.cancelledBy === 'customer') {
          return { customer: 'customer_cancelled_self', barber: 'barber_cancelled_by_customer' };
        }
        if (b.cancelledBy === 'barber') return { customer: 'customer_cancelled_by_shop' };
        // Admin or system: neither party acted, so both hear about it.
        return { customer: 'customer_cancelled_by_shop', barber: 'barber_cancelled' };
    }
  }

  function bookingHandler(event: keyof BookingEvents) {
    return (booking: BookingDetail) =>
      enqueue({ event: `booking_${event}`, bookingId: booking.id }, async () => {
        const label = { event: `booking_${event}`, bookingId: booking.id };
        const parties = await repo.findBookingParties(db, booking.id);
        if (!parties) {
          logger.warn(label, 'notification_skipped');
          return;
        }
        const plan = bookingPlan(event, booking);
        const customerName = parties.customer?.name ?? null;
        const sends: Promise<void>[] = [];
        if (plan.customer && parties.customer) {
          const rendered = bookingEmail({
            kind: plan.customer,
            recipientName: parties.customer.name,
            booking,
            customerName,
            appUrl,
          });
          sends.push(send(label, parties.customer, rendered));
        }
        if (plan.barber) {
          const rendered = bookingEmail({
            kind: plan.barber,
            recipientName: parties.barber.name,
            booking,
            customerName,
            appUrl,
          });
          sends.push(send(label, parties.barber, rendered));
        }
        await Promise.all(sends);
      });
  }

  const bookingEvents: BookingEvents = {
    created: bookingHandler('created'),
    confirmed: bookingHandler('confirmed'),
    rescheduled: bookingHandler('rescheduled'),
    cancelled: bookingHandler('cancelled'),
  };

  // ---- Reviews (bell rows only, task 8.3) ----

  const reviewEvents: ReviewEvents = {
    created: (review: ReviewEventPayload) =>
      enqueue({ event: 'review_created', reviewId: review.id }, () => Promise.resolve()),
    replied: (review: ReviewEventPayload) =>
      enqueue({ event: 'review_replied', reviewId: review.id }, () => Promise.resolve()),
  };

  // ---- Shops ----

  function shopHandler(event: 'approved' | 'rejected') {
    return (shop: { id: string; reason?: string }) =>
      enqueue({ event: `shop_${event}`, shopId: shop.id }, async () => {
        const label = { event: `shop_${event}`, shopId: shop.id };
        const found = await repo.findShopOwner(db, shop.id);
        if (!found) {
          logger.warn(label, 'notification_skipped');
          return;
        }
        const base = { name: found.owner.name, shopName: found.shop.name, appUrl };
        const rendered =
          event === 'approved'
            ? shopApprovedEmail(base)
            : shopRejectedEmail({ ...base, reason: shop.reason ?? found.shop.rejectReason });
        await send(label, found.owner, rendered);
      });
  }

  const shopEvents: ShopEvents = {
    approved: shopHandler('approved'),
    rejected: shopHandler('rejected'),
  };

  async function drain(): Promise<void> {
    while (pending.size > 0) await Promise.allSettled([...pending]);
  }

  return { bookingEvents, reviewEvents, shopEvents, drain };
}
