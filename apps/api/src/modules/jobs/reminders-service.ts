import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { EmailSender } from '../../lib/email';
import { findBooking } from '../bookings/repository';
import { findBookingParties } from '../notifications/repository';
import { reminderEmail } from '../notifications/templates/reminder';
import { claimDueReminders, type ReminderWindow } from './repository';

export type ReminderRunResult = { sent24h: number; sent1h: number; failed: number };

export type ReminderServiceDeps = {
  db: Db;
  email: EmailSender;
  appUrl: string;
  logger: Logger;
  now?: () => Date;
};

/**
 * `POST /jobs/reminders` and the local `node-cron` schedule (task 8.4). Bookings are claimed before sending, so a
 * failed send is logged and counted but never retried: at most once beats a duplicate reminder (spec 8 §6 Q2).
 */
export function createReminderService({
  db,
  email,
  appUrl,
  logger,
  now = () => new Date(),
}: ReminderServiceDeps) {
  async function sendOne(
    window: ReminderWindow,
    bookingId: string,
    at: Date,
  ): Promise<'sent' | 'skipped' | 'failed'> {
    try {
      const [booking, parties] = await Promise.all([
        findBooking(db, bookingId),
        findBookingParties(db, bookingId),
      ]);
      if (!booking || !parties?.customer) throw new Error('booking_or_customer_missing');
      // Cancelled (or otherwise changed) between the claim and now: nothing to remind (Phase 8 review).
      if (booking.status !== 'confirmed') {
        logger.info({ event: 'reminder_skipped', bookingId, window }, 'reminder_skipped');
        return 'skipped';
      }
      await email.send({
        to: parties.customer.email,
        ...reminderEmail({
          window,
          name: parties.customer.name,
          startsAt: booking.startsAt.toISOString(),
          shop: {
            name: booking.shop.name,
            address: booking.shop.address,
            timezone: booking.shop.timezone,
            lat: booking.shop.lat,
            lng: booking.shop.lng,
          },
          staffName: booking.staff.name,
          services: booking.services.map((s) => s.name),
          totalPrice: booking.totalPrice,
          appUrl,
          sentAt: at.toISOString(),
        }),
      });
      return 'sent';
    } catch (error) {
      logger.error(
        {
          event: 'reminder_failed',
          bookingId,
          window,
          err: error instanceof Error ? error.name : typeof error,
        },
        'reminder_failed',
      );
      return 'failed';
    }
  }

  async function runWindow(window: ReminderWindow, at: Date) {
    const ids = await claimDueReminders(db, window, at);
    const results = await Promise.all(ids.map((id) => sendOne(window, id, at)));
    return {
      sent: results.filter((r) => r === 'sent').length,
      failed: results.filter((r) => r === 'failed').length,
    };
  }

  async function run(): Promise<ReminderRunResult> {
    const at = now();
    const day = await runWindow('24h', at);
    const hour = await runWindow('1h', at);
    const result = { sent24h: day.sent, sent1h: hour.sent, failed: day.failed + hour.failed };
    logger.info({ event: 'reminder_run', ...result }, 'reminder_run');
    return result;
  }

  return { run, sendOne };
}

export type ReminderService = ReturnType<typeof createReminderService>;
