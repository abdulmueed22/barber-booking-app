import type { AuthUser } from '@barber/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { refreshTokens, users } from '../../db/schema';

/** Every column the API may return. Never includes `passwordHash`. */
export const publicUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  phone: users.phone,
  role: users.role,
  avatarUrl: users.avatarUrl,
  emailVerified: users.emailVerified,
  isActive: users.isActive,
  createdAt: users.createdAt,
};

export type PublicUserRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: AuthUser['role'];
  avatarUrl: string | null;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: Date;
};

export function toAuthUser(row: PublicUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    avatarUrl: row.avatarUrl,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt.toISOString(),
  };
}

export type NewUser = {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'customer' | 'barber';
};

export async function insertUser(db: DbOrTx, user: NewUser): Promise<PublicUserRow> {
  const [row] = await db.insert(users).values(user).returning(publicUserColumns);
  if (!row) throw new Error('insertUser returned no row');
  return row;
}

/** The only query that reads `passwordHash`; used by login alone. */
export async function findCredentialsByEmail(
  db: DbOrTx,
  email: string,
): Promise<(PublicUserRow & { passwordHash: string }) | undefined> {
  const [row] = await db
    .select({ ...publicUserColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return row;
}

export async function findPublicUserById(
  db: DbOrTx,
  id: string,
): Promise<PublicUserRow | undefined> {
  const [row] = await db.select(publicUserColumns).from(users).where(eq(users.id, id)).limit(1);
  return row;
}

export async function touchLastLogin(db: DbOrTx, id: string): Promise<void> {
  await db
    .update(users)
    .set({ lastLoginAt: sql`now()`, updatedAt: sql`now()` })
    .where(eq(users.id, id));
}

export type RefreshTokenRow = {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
};

/** Refresh token plus checks computed with the database clock. */
export type LockedRefreshTokenRow = RefreshTokenRow & {
  isExpired: boolean;
  /** Revoked by rotation less than `reuseIntervalSec` ago. */
  inReuseInterval: boolean;
};

const refreshTokenColumns = {
  id: refreshTokens.id,
  userId: refreshTokens.userId,
  expiresAt: refreshTokens.expiresAt,
  revokedAt: refreshTokens.revokedAt,
  replacedById: refreshTokens.replacedById,
};

export async function insertRefreshToken(
  db: DbOrTx,
  token: { userId: string; tokenHash: string; expiresAt: Date },
): Promise<{ id: string }> {
  const [row] = await db.insert(refreshTokens).values(token).returning({ id: refreshTokens.id });
  if (!row) throw new Error('insertRefreshToken returned no row');
  return row;
}

/** Locks the row until the transaction ends, so concurrent refreshes of one token run in turn. */
export async function findRefreshTokenForUpdate(
  db: DbOrTx,
  tokenHash: string,
  reuseIntervalSec: number,
): Promise<LockedRefreshTokenRow | undefined> {
  const [row] = await db
    .select({
      ...refreshTokenColumns,
      isExpired: sql<boolean>`${refreshTokens.expiresAt} <= now()`,
      inReuseInterval: sql<boolean>`coalesce(${refreshTokens.replacedById} is not null and ${refreshTokens.revokedAt} > now() - make_interval(secs => ${reuseIntervalSec}), false)`,
    })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1)
    .for('update');
  return row;
}

export async function findRefreshTokenByHash(
  db: DbOrTx,
  tokenHash: string,
): Promise<RefreshTokenRow | undefined> {
  const [row] = await db
    .select(refreshTokenColumns)
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);
  return row;
}

export async function markRotated(db: DbOrTx, id: string, replacedById: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: sql`now()`, replacedById, updatedAt: sql`now()` })
    .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)));
}

export async function revokeToken(db: DbOrTx, id: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)));
}

/** Logs a user out everywhere. Reused by password reset and admin deactivation (9.3). */
export async function revokeAllForUser(db: DbOrTx, userId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}
