import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { bookings } from './bookings';
import { id, timestamps, timestamptz } from './columns';
import { shops } from './shops';
import { users } from './users';

/** One review per completed booking (FR-REV-01..04). */
export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' })
      .unique('one_review_per_booking'),
    customerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'restrict' }),
    rating: smallint().notNull(),
    comment: varchar({ length: 1000 }),
    barberReply: varchar({ length: 1000 }),
    barberRepliedAt: timestamptz(),
    isHidden: boolean().notNull().default(false),
    reportCount: integer().notNull().default(0),
    /** When an admin last kept, hid or un-hid the review (task 9.4). Reports after it re-open the queue. */
    moderatedAt: timestamptz(),
    ...timestamps,
  },
  (t) => [
    index('reviews_shop_created_idx').on(t.shopId, t.createdAt),
    check('rating_range', sql`rating BETWEEN 1 AND 5`),
    check('reviews_report_count_nonneg', sql`report_count >= 0`),
  ],
);

/** One report per user per review, so a single user cannot inflate `report_count`. */
export const reviewReports = pgTable(
  'review_reports',
  {
    reviewId: uuid()
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: varchar({ length: 300 }),
    ...timestamps,
  },
  (t) => [primaryKey({ name: 'review_reports_pkey', columns: [t.reviewId, t.userId] })],
);
