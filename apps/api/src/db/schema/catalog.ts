import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { id, money, timestamps } from './columns';
import { shops } from './shops';
import { users } from './users';

/** Service categories shown in filters: Haircut, Beard, Facial, Colour (FR-SHOP-06). */
export const categories = pgTable('categories', {
  id: id(),
  name: varchar({ length: 60 }).notNull().unique('categories_name_unique'),
  slug: varchar({ length: 60 }).notNull().unique('categories_slug_unique'),
  sortOrder: integer().notNull().default(0),
  isActive: boolean().notNull().default(true),
  ...timestamps,
});

/**
 * Cities shown in the search filters (task 9.7). `shops.city` stays free text; the filter list is the active rows
 * here that have at least one public shop, matched case-insensitively by name.
 */
export const cities = pgTable(
  'cities',
  {
    id: id(),
    name: varchar({ length: 80 }).notNull(),
    slug: varchar({ length: 90 }).notNull().unique('cities_slug_unique'),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('cities_name_lower_unique').on(sql`lower(${t.name})`)],
);

/** A bookable service of one shop. */
export const services = pgTable(
  'services',
  {
    id: id(),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    categoryId: uuid().references(() => categories.id, { onDelete: 'set null' }),
    name: varchar({ length: 100 }).notNull(),
    description: varchar({ length: 500 }),
    durationMin: integer().notNull(),
    price: money().notNull(),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index('services_shop_id_idx').on(t.shopId),
    check('services_duration_range', sql`duration_min BETWEEN 5 AND 480`),
    check('services_price_nonneg', sql`price >= 0`),
  ],
);

/** Barbers working in a shop. Every shop has at least one row (the owner, task 3.2). */
export const staff = pgTable(
  'staff',
  {
    id: id(),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    /** Set on the owner's default staff row. */
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    name: varchar({ length: 100 }).notNull(),
    photoUrl: text(),
    photoPublicId: text(),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [index('staff_shop_id_idx').on(t.shopId)],
);

/** Which staff offer which services (FR-SHOP-07). */
export const staffServices = pgTable(
  'staff_services',
  {
    staffId: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    serviceId: uuid()
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ name: 'staff_services_pkey', columns: [t.staffId, t.serviceId] }),
    index('staff_services_service_id_idx').on(t.serviceId),
  ],
);
