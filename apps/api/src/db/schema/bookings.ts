import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { services, staff } from './catalog';
import { id, money, timestamps, timestamptz } from './columns';
import { bookingActor, bookingStatus } from './enums';
import { shops } from './shops';
import { users } from './users';

/**
 * A customer booking or a walk-in (FR-BOOK-01..09).
 *
 * Double-booking is blocked by the exclusion constraint `no_staff_overlap`
 * (migration `0003_no_staff_overlap.sql`): no two `pending`/`confirmed` bookings of the same staff
 * may overlap in `[starts_at, ends_at)`. Drizzle cannot express it, so drizzle-kit does not see it.
 * A violation raises Postgres `23P01`, which the error handler maps to 409 `SLOT_TAKEN`.
 */
export const bookings = pgTable(
  'bookings',
  {
    id: id(),
    /** Null only for walk-ins (task 6.4). */
    customerId: uuid().references(() => users.id, { onDelete: 'restrict' }),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'restrict' }),
    staffId: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    startsAt: timestamptz().notNull(),
    endsAt: timestamptz().notNull(),
    status: bookingStatus().notNull().default('pending'),
    totalPrice: money().notNull(),
    note: varchar({ length: 500 }),
    cancelReason: varchar({ length: 500 }),
    cancelledBy: bookingActor(),
    cancelledAt: timestamptz(),
    isWalkIn: boolean().notNull().default(false),
    walkInName: varchar({ length: 100 }),
    /** Idempotent reminders (task 8.4). */
    reminder24hSentAt: timestamptz(),
    reminder1hSentAt: timestamptz(),
    ...timestamps,
  },
  (t) => [
    index('bookings_shop_starts_idx').on(t.shopId, t.startsAt),
    index('bookings_customer_starts_idx').on(t.customerId, t.startsAt),
    /** Platform-wide date filters: admin dashboard and bookings list (tasks 9.5, 9.6). */
    index('bookings_starts_at_idx').on(t.startsAt),
    /** The reminder job's window query (task 8.4). */
    index('bookings_reminder_due_idx')
      .on(t.startsAt)
      .where(sql`status = 'confirmed' AND customer_id IS NOT NULL`),
    check('valid_range', sql`ends_at > starts_at`),
    check('bookings_total_price_nonneg', sql`total_price >= 0`),
    check('bookings_walk_in_customer', sql`is_walk_in OR customer_id IS NOT NULL`),
  ],
);

/** Services in a booking, with name, price and duration copied at booking time (price history). */
export const bookingServices = pgTable(
  'booking_services',
  {
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    serviceId: uuid()
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    serviceName: varchar({ length: 100 }).notNull(),
    priceAtBooking: money().notNull(),
    durationAtBooking: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ name: 'booking_services_pkey', columns: [t.bookingId, t.serviceId] }),
    check('booking_services_values_valid', sql`price_at_booking >= 0 AND duration_at_booking > 0`),
  ],
);
