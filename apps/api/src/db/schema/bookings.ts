import { boolean, index, integer, pgTable, primaryKey, uuid, varchar } from 'drizzle-orm/pg-core';
import { services, staff } from './catalog';
import { id, money, timestamps, timestamptz } from './columns';
import { bookingActor, bookingStatus } from './enums';
import { shops } from './shops';
import { users } from './users';

/**
 * A customer booking or a walk-in (FR-BOOK-01..09).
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
  (t) => [primaryKey({ name: 'booking_services_pkey', columns: [t.bookingId, t.serviceId] })],
);
