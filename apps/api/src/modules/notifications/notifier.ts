import type { BookingDetail } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { EmailSender, RenderedEmail } from '../../lib/email';
import type { BookingEvents } from '../bookings/events';
import type { ReviewEventPayload, ReviewEvents } from '../reviews/events';
import type { ShopEvents } from '../shops/events';
import * as repo from './repository';
import { bookingEmail, type BookingEmailKind } from './templates/booking';
import { formatEmailTime } from './templates/layout';
import {
  shopApprovedEmail,
  shopReactivatedEmail,
  shopRejectedEmail,
  shopSuspendedEmail,
} from './templates/shop';

/**
 * Every notification side effect (spec 8 §4 "Shared contracts"). Each handler returns at once and queues one
 * background job (`setImmediate`) that loads recipients, inserts the bell rows, then sends emails. `drain()` waits for queued jobs.
 */
export type Notifier = {
  bookingEvents: BookingEvents;
  reviewEvents: ReviewEvents;
  shopEvents: ShopEvents;
  /** Resolves when every queued job has settled (tests, graceful shutdown). */
  drain(): Promise<void>;
};

export type NotifierDeps = { db: Db; email: EmailSender; appUrl: string; logger: Logger };

const TITLE_MAX = 150;
const BODY_MAX = 500;
const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** A bell row for an active user; inactive users get none (spec 8 §4). */
function row(
  to: { id: string; isActive: boolean },
  type: repo.NewNotification['type'],
  title: string,
  body: string | null,
  link: string,
): repo.NewNotification | null {
  if (!to.isActive) return null;
  return {
    userId: to.id,
    type,
    title: clip(title, TITLE_MAX),
    body: body === null ? null : clip(body, BODY_MAX),
    link,
  };
}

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

  /** One INSERT per event (spec 8.3), before the emails; a failure is logged like a send failure. */
  async function insertRows(label: JobLabel, rows: (repo.NewNotification | null)[]): Promise<void> {
    const present = rows.filter((r): r is repo.NewNotification => r !== null);
    try {
      await repo.insertNotifications(db, present);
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

  /** Bell rows per the matrix: the other party only (spec 8.3 row content table). */
  function bookingRows(
    event: keyof BookingEvents,
    b: BookingDetail,
    parties: repo.BookingParties,
  ): (repo.NewNotification | null)[] {
    const time = formatEmailTime(b.startsAt, b.shop.timezone);
    const customer = parties.customer?.name ?? 'A customer';
    const services = b.services.map((s) => s.name).join(', ');
    const toCustomer = (type: repo.NewNotification['type'], title: string, body: string) =>
      parties.customer ? row(parties.customer, type, title, body, '/account/bookings') : null;
    const toBarber = (type: repo.NewNotification['type'], title: string, body: string) =>
      row(parties.barber, type, title, body, '/barber/bookings');
    switch (event) {
      case 'created':
        return [
          toBarber(
            'booking_created',
            b.status === 'confirmed' ? 'New booking' : 'New booking request',
            `${customer} · ${services} · ${time}`,
          ),
        ];
      case 'confirmed':
        return [toCustomer('booking_confirmed', 'Booking confirmed', `${b.shop.name} · ${time}`)];
      case 'rescheduled':
        return [toBarber('booking_rescheduled', 'Booking moved', `${customer} · new time ${time}`)];
      case 'cancelled': {
        const reason = b.cancelReason ? ` · Reason: ${b.cancelReason}` : '';
        const forCustomer = toCustomer(
          'booking_cancelled',
          'Booking cancelled',
          `${b.shop.name} · ${time}${reason}`,
        );
        const forBarber = toBarber(
          'booking_cancelled',
          'Booking cancelled',
          `${customer} · ${time}`,
        );
        if (b.cancelledBy === 'customer') return [forBarber];
        if (b.cancelledBy === 'barber') return [forCustomer];
        return [forCustomer, forBarber];
      }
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
        await insertRows(label, bookingRows(event, booking, parties));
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

  // ---- Reviews (bell rows only, FR-NOTI-03) ----

  function reviewHandler(event: 'created' | 'replied') {
    return (review: ReviewEventPayload) =>
      enqueue({ event: `review_${event}`, reviewId: review.id }, async () => {
        const label = { event: `review_${event}`, reviewId: review.id };
        // The event carries no comment text (Phase 7 contract), so the review is read here.
        const found = await repo.findReviewForNotification(db, review.id);
        if (!found) {
          logger.warn(label, 'notification_skipped');
          return;
        }
        if (event === 'created') {
          if (found.isHidden) return; // hidden reviews create no row
          const comment = found.comment?.trim();
          await insertRows(label, [
            row(
              { id: found.ownerId, isActive: found.ownerActive },
              'review_created',
              `New ${found.rating}-star review`,
              comment ? clip(comment, 120) : null,
              '/barber/reviews',
            ),
          ]);
          return;
        }
        await insertRows(label, [
          row(
            { id: found.customerId, isActive: found.customerActive },
            'review_replied',
            `${found.shopName} replied to your review`,
            null,
            '/account/reviews',
          ),
        ]);
      });
  }

  const reviewEvents: ReviewEvents = {
    created: reviewHandler('created'),
    replied: reviewHandler('replied'),
  };

  // ---- Shops ----

  type ShopEvent = keyof ShopEvents;

  /** Bell row content per shop event (spec 8.3 row table, plus the Phase 9 suspend/reactivate rows). */
  const SHOP_ROWS: Record<
    ShopEvent,
    { type: repo.NewNotification['type']; title: string; withReason: boolean }
  > = {
    approved: { type: 'shop_approved', title: 'Your shop is live', withReason: false },
    rejected: { type: 'shop_rejected', title: 'Your shop needs changes', withReason: true },
    suspended: { type: 'shop_suspended', title: 'Your shop is suspended', withReason: true },
    reactivated: { type: 'shop_reactivated', title: 'Your shop is live again', withReason: false },
  };

  function shopHandler(event: ShopEvent) {
    return (shop: { id: string; reason?: string }) =>
      enqueue({ event: `shop_${event}`, shopId: shop.id }, async () => {
        const label = { event: `shop_${event}`, shopId: shop.id };
        const found = await repo.findShopOwner(db, shop.id);
        if (!found) {
          logger.warn(label, 'notification_skipped');
          return;
        }
        const reason =
          shop.reason || (event === 'rejected' ? found.shop.rejectReason : null) || null;
        const plan = SHOP_ROWS[event];
        await insertRows(label, [
          row(
            found.owner,
            plan.type,
            plan.title,
            plan.withReason && reason ? clip(reason, 300) : null,
            '/barber/shop',
          ),
        ]);
        const base = { name: found.owner.name, shopName: found.shop.name, appUrl };
        const rendered =
          event === 'approved'
            ? shopApprovedEmail(base)
            : event === 'rejected'
              ? shopRejectedEmail({ ...base, reason })
              : event === 'suspended'
                ? shopSuspendedEmail({ ...base, reason })
                : shopReactivatedEmail(base);
        await send(label, found.owner, rendered);
      });
  }

  const shopEvents: ShopEvents = {
    approved: shopHandler('approved'),
    rejected: shopHandler('rejected'),
    suspended: shopHandler('suspended'),
    reactivated: shopHandler('reactivated'),
  };

  async function drain(): Promise<void> {
    while (pending.size > 0) await Promise.allSettled([...pending]);
  }

  return { bookingEvents, reviewEvents, shopEvents, drain };
}
