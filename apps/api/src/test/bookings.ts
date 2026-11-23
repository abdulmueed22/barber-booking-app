import type { BookingActor, BookingStatus } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { db } from '../db/client';
import { bookingServices, bookings } from '../db/schema';

/** Booking fixtures inserted straight into the database (no slot rules), for barber-side tests. */

export const TEST_TZ = 'Asia/Karachi';

/** A shop-local wall-clock time in Karachi as a UTC instant. */
export const pkt = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TEST_TZ);

export type FixtureBooking = {
  shopId: string;
  staffId: string;
  serviceId: string;
  start: Date;
  durationMin?: number;
  status?: BookingStatus;
  customerId?: string | null;
  walkInName?: string | null;
  price?: number;
  note?: string | null;
  cancel?: { reason: string; by: BookingActor };
};

export async function insertTestBooking(b: FixtureBooking): Promise<string> {
  const durationMin = b.durationMin ?? 30;
  const price = b.price ?? 800;
  const isWalkIn = b.customerId === null || b.customerId === undefined;
  const [row] = await db
    .insert(bookings)
    .values({
      shopId: b.shopId,
      staffId: b.staffId,
      customerId: b.customerId ?? null,
      startsAt: b.start,
      endsAt: new Date(b.start.getTime() + durationMin * 60_000),
      status: b.status ?? 'confirmed',
      totalPrice: price,
      note: b.note ?? null,
      isWalkIn,
      walkInName: isWalkIn ? (b.walkInName ?? null) : null,
      ...(b.cancel
        ? { cancelReason: b.cancel.reason, cancelledBy: b.cancel.by, cancelledAt: new Date() }
        : {}),
    })
    .returning({ id: bookings.id });
  await db.insert(bookingServices).values({
    bookingId: row!.id,
    serviceId: b.serviceId,
    serviceName: 'Haircut',
    priceAtBooking: price,
    durationAtBooking: durationMin,
  });
  return row!.id;
}
