import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { staff } from './catalog';
import { id, timestamps, timestamptz } from './columns';
import { shopStatus } from './enums';
import { users } from './users';

/** A barber shop. One per barber account in v1.0 (FR-SHOP-01/02). */
export const shops = pgTable(
  'shops',
  {
    id: id(),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' })
      .unique('shops_owner_id_unique'),
    name: varchar({ length: 120 }).notNull(),
    slug: varchar({ length: 140 }).notNull().unique('shops_slug_unique'),
    description: text(),
    phone: varchar({ length: 20 }),
    address: text(),
    city: varchar({ length: 80 }),
    area: varchar({ length: 80 }),
    lat: numeric({ precision: 9, scale: 6, mode: 'number' }),
    lng: numeric({ precision: 9, scale: 6, mode: 'number' }),
    logoUrl: text(),
    /** Cloudinary public id, needed to delete the asset. Null for seed placeholders. */
    logoPublicId: text(),
    coverUrl: text(),
    coverPublicId: text(),
    status: shopStatus().notNull().default('pending'),
    rejectReason: text(),
    /** Set when the owner submits for approval. Pending + null = a draft still in the wizard. */
    submittedAt: timestamptz(),
    approvedAt: timestamptz(),
    avgRating: numeric({ precision: 3, scale: 2, mode: 'number' }).notNull().default(0),
    reviewCount: integer().notNull().default(0),
    autoConfirm: boolean().notNull().default(false),
    /** FR-BOOK-04: earliest booking is now + this many minutes. */
    minNoticeMin: integer().notNull().default(60),
    /** FR-BOOK-04: latest booking date. */
    maxDaysAhead: integer().notNull().default(30),
    timezone: varchar({ length: 64 }).notNull().default('Asia/Karachi'),
    /** Last chatbot indexing (task 10.3). */
    indexedAt: timestamptz(),
    ...timestamps,
  },
  (t) => [
    index('shops_status_city_idx').on(t.status, t.city),
    index('shops_name_trgm_idx').using('gin', t.name.op('gin_trgm_ops')),
    check('shops_booking_window', sql`min_notice_min >= 0 AND max_days_ahead BETWEEN 1 AND 365`),
    check('shops_rating_range', sql`avg_rating BETWEEN 0 AND 5 AND review_count >= 0`),
    check(
      'shops_lat_lng_range',
      sql`(lat IS NULL OR lat BETWEEN -90 AND 90) AND (lng IS NULL OR lng BETWEEN -180 AND 180)`,
    ),
  ],
);

/** Gallery photos, max 10 per shop (enforced in the service, task 3.7). */
export const shopPhotos = pgTable(
  'shop_photos',
  {
    id: id(),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    url: text().notNull(),
    publicId: text(),
    sortOrder: integer().notNull().default(0),
    isHidden: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index('shop_photos_shop_sort_idx').on(t.shopId, t.sortOrder)],
);

/** Opening hours, one row per weekday (0 = Sunday … 6 = Saturday), shop-local wall-clock time. */
export const shopHours = pgTable(
  'shop_hours',
  {
    id: id(),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    weekday: smallint().notNull(),
    opensAt: time(),
    closesAt: time(),
    isClosed: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique('shop_hours_shop_weekday_unique').on(t.shopId, t.weekday),
    check('shop_hours_weekday_range', sql`weekday BETWEEN 0 AND 6`),
    // Overnight hours (closing after midnight) are not supported in v1.0.
    check(
      'shop_hours_open_range',
      sql`is_closed OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at)`,
    ),
  ],
);

/** Holidays and time off. A null `staffId` closes the whole shop (FR-SHOP-05). */
export const timeOff = pgTable(
  'time_off',
  {
    id: id(),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    staffId: uuid().references(() => staff.id, { onDelete: 'cascade' }),
    startsAt: timestamptz().notNull(),
    endsAt: timestamptz().notNull(),
    reason: varchar({ length: 200 }),
    ...timestamps,
  },
  (t) => [
    index('time_off_shop_starts_idx').on(t.shopId, t.startsAt),
    check('time_off_valid_range', sql`ends_at > starts_at`),
  ],
);
