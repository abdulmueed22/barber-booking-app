import { numeric, timestamp, uuid } from 'drizzle-orm/pg-core';

/** `uuid primary key default gen_random_uuid()`. */
export const id = () => uuid().primaryKey().defaultRandom();

/** An instant, stored as `timestamptz` (UTC). */
export const timestamptz = () => timestamp({ withTimezone: true });

/** `created_at` and `updated_at` on every table. `updated_at` is refreshed by Drizzle on update. */
export const timestamps = {
  createdAt: timestamptz().notNull().defaultNow(),
  updatedAt: timestamptz()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** PKR amount, `numeric(10,2)`, read as a JS number. */
export const money = () => numeric({ precision: 10, scale: 2, mode: 'number' });
