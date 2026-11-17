import { index, pgTable, primaryKey, text, uuid, varchar } from 'drizzle-orm/pg-core';
import { id, timestamps, timestamptz } from './columns';
import { shops } from './shops';
import { users } from './users';

/** Customers' saved shops (FR-SRCH-05). */
export const favourites = pgTable(
  'favourites',
  {
    customerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shopId: uuid()
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ name: 'favourites_pkey', columns: [t.customerId, t.shopId] }),
    index('favourites_shop_id_idx').on(t.shopId),
  ],
);

/** In-app bell notifications (FR-NOTI-03). `type` values are owned by task 8.3. */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: varchar({ length: 50 }).notNull(),
    title: varchar({ length: 150 }).notNull(),
    body: varchar({ length: 500 }),
    /** Relative app path. */
    link: text(),
    readAt: timestamptz(),
    ...timestamps,
  },
  (t) => [index('notifications_user_read_created_idx').on(t.userId, t.readAt, t.createdAt)],
);
