import { index, jsonb, pgTable, uuid, varchar } from 'drizzle-orm/pg-core';
import { id, timestamps } from './columns';
import { users } from './users';

/** Audit trail of admin actions (FR-ADM-08). `action` values are owned by task 9.1. */
export const adminLogs = pgTable(
  'admin_logs',
  {
    id: id(),
    adminId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    action: varchar({ length: 60 }).notNull(),
    targetType: varchar({ length: 40 }).notNull(),
    targetId: uuid(),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    index('admin_logs_created_idx').on(t.createdAt),
    index('admin_logs_admin_id_idx').on(t.adminId),
    /** History of one shop or user (tasks 9.2, 9.3, 9.8). */
    index('admin_logs_target_idx').on(t.targetType, t.targetId, t.createdAt),
  ],
);
