import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { id, timestamps, timestamptz } from './columns';
import { userRole } from './enums';

/** One table for all roles (FR-AUTH-01). Emails are stored trimmed and lowercase. */
export const users = pgTable(
  'users',
  {
    id: id(),
    name: varchar({ length: 100 }).notNull(),
    email: varchar({ length: 254 }).notNull(),
    phone: varchar({ length: 20 }),
    /** Never select this column by default in repositories. */
    passwordHash: text().notNull(),
    role: userRole().notNull().default('customer'),
    avatarUrl: text(),
    isActive: boolean().notNull().default(true),
    emailVerified: boolean().notNull().default(false),
    lastLoginAt: timestamptz(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
    index('users_role_idx').on(t.role),
  ],
);

/** Hashed, rotating refresh tokens (ARCHITECTURE §6). */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique('refresh_tokens_token_hash_unique'),
    expiresAt: timestamptz().notNull(),
    revokedAt: timestamptz(),
    replacedById: uuid().references((): AnyPgColumn => refreshTokens.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (t) => [index('refresh_tokens_user_id_idx').on(t.userId)],
);

/** Single-use, 30-minute password reset links (task 2.5). */
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique('password_reset_tokens_token_hash_unique'),
    expiresAt: timestamptz().notNull(),
    usedAt: timestamptz(),
    ...timestamps,
  },
  (t) => [index('password_reset_tokens_user_id_idx').on(t.userId)],
);

/** Single-use, 24-hour email verification links (task 2.6). Same shape as `password_reset_tokens`. */
export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique('email_verification_tokens_token_hash_unique'),
    expiresAt: timestamptz().notNull(),
    usedAt: timestamptz(),
    ...timestamps,
  },
  (t) => [index('email_verification_tokens_user_id_idx').on(t.userId)],
);
