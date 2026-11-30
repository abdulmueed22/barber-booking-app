import type { AuthUser } from '@barber/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import {
  emailVerificationTokens,
  passwordResetTokens,
  refreshTokens,
  users,
} from '../../db/schema';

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
  /** Whether a password is set; the hash itself is never selected here (Phase 11 review). */
  hasPassword: sql<boolean>`${users.passwordHash} IS NOT NULL`,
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
  hasPassword: boolean;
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
    hasPassword: row.hasPassword,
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

/** Reads `passwordHash` for login. `findPasswordHashById` is the only other such query. */
export async function findCredentialsByEmail(
  db: DbOrTx,
  email: string,
): Promise<(PublicUserRow & { passwordHash: string | null }) | undefined> {
  const [row] = await db
    .select({ ...publicUserColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return row;
}

/** Password hash of one user, for change-password only. */
export async function findPasswordHashById(
  db: DbOrTx,
  id: string,
): Promise<{ passwordHash: string | null; isActive: boolean } | undefined> {
  const [row] = await db
    .select({ passwordHash: users.passwordHash, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, id))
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

/** A user with their linked Google id, for Google sign-in (task 11.6). */
export type GoogleCandidate = PublicUserRow & { googleSub: string | null };

export async function findUserByGoogleSub(
  db: DbOrTx,
  sub: string,
): Promise<GoogleCandidate | undefined> {
  const [row] = await db
    .select({ ...publicUserColumns, googleSub: users.googleSub })
    .from(users)
    .where(eq(users.googleSub, sub))
    .limit(1);
  return row;
}

/** Locks the row, so two parallel sign-ins cannot both link or both create. */
export async function findUserByEmailForUpdate(
  db: DbOrTx,
  email: string,
): Promise<GoogleCandidate | undefined> {
  const [row] = await db
    .select({ ...publicUserColumns, googleSub: users.googleSub })
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1)
    .for('update');
  return row;
}

/**
 * Links a Google id to an existing account; Google has verified the email. Keeps an existing avatar.
 * `clearPassword` drops a password nobody proved they own (an unverified local account; Phase 11 review).
 */
export async function linkGoogleAccount(
  db: DbOrTx,
  id: string,
  google: { sub: string; picture: string | null },
  { clearPassword = false }: { clearPassword?: boolean } = {},
): Promise<PublicUserRow> {
  const [row] = await db
    .update(users)
    .set({
      googleSub: google.sub,
      emailVerified: true,
      ...(clearPassword ? { passwordHash: null } : {}),
      avatarUrl: sql`coalesce(${users.avatarUrl}, ${google.picture})`,
      updatedAt: sql`now()`,
    })
    .where(eq(users.id, id))
    .returning(publicUserColumns);
  if (!row) throw new Error('linkGoogleAccount: user vanished');
  return row;
}

export async function insertGoogleUser(
  db: DbOrTx,
  user: {
    name: string;
    email: string;
    role: 'customer' | 'barber';
    googleSub: string;
    avatarUrl: string | null;
  },
): Promise<PublicUserRow> {
  const [row] = await db
    .insert(users)
    .values({ ...user, passwordHash: null, emailVerified: true })
    .returning(publicUserColumns);
  if (!row) throw new Error('insertGoogleUser returned no row');
  return row;
}

/** Own name and phone (task 11.7). Undefined when the user is gone or inactive. */
export async function updateProfile(
  db: DbOrTx,
  id: string,
  profile: { name: string; phone: string | null },
): Promise<PublicUserRow | undefined> {
  const [row] = await db
    .update(users)
    .set({ name: profile.name, phone: profile.phone, updatedAt: sql`now()` })
    .where(and(eq(users.id, id), eq(users.isActive, true)))
    .returning(publicUserColumns);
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
  /** Rotated less than `reuseIntervalSec` ago, and its successor is still active. */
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
      // A harmless race only while the token that replaced it is still active. After logout,
      // password reset or reuse detection revoked the successor, the old token is dead too.
      inReuseInterval: sql<boolean>`coalesce(
        ${refreshTokens.replacedById} is not null
        and ${refreshTokens.revokedAt} > now() - make_interval(secs => ${reuseIntervalSec})
        and exists (
          select 1 from refresh_tokens successor
          -- Drizzle renders single-table columns unqualified, so name the outer row explicitly.
          where successor.id = "refresh_tokens"."replaced_by_id" and successor.revoked_at is null
        ),
        false)`,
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

/** Ends every unused reset link of a user, so only the newest one works. */
export async function invalidateResetTokens(db: DbOrTx, userId: string): Promise<void> {
  await db
    .update(passwordResetTokens)
    .set({ usedAt: sql`now()` })
    .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
}

export async function insertResetToken(
  db: DbOrTx,
  token: { userId: string; tokenHash: string; expiresAt: Date },
): Promise<void> {
  await db.insert(passwordResetTokens).values(token);
}

/** Atomic single use: marks the token used and returns its user, or undefined if invalid. */
export async function consumeResetToken(
  db: DbOrTx,
  tokenHash: string,
): Promise<{ userId: string } | undefined> {
  const [row] = await db
    .update(passwordResetTokens)
    .set({ usedAt: sql`now()` })
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        sql`${passwordResetTokens.expiresAt} > now()`,
      ),
    )
    .returning({ userId: passwordResetTokens.userId });
  return row;
}

export async function updatePassword(
  db: DbOrTx,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}

/** Ends every unused verification link of a user, so only the newest one works (task 2.6). */
export async function invalidateVerifyTokens(db: DbOrTx, userId: string): Promise<void> {
  await db
    .update(emailVerificationTokens)
    .set({ usedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(emailVerificationTokens.userId, userId), isNull(emailVerificationTokens.usedAt)));
}

export async function insertVerifyToken(
  db: DbOrTx,
  token: { userId: string; tokenHash: string; expiresAt: Date },
): Promise<void> {
  await db.insert(emailVerificationTokens).values(token);
}

/** Atomic single use: marks the token used and returns its user, or undefined if unknown, used or expired. */
export async function consumeVerifyToken(
  db: DbOrTx,
  tokenHash: string,
): Promise<{ userId: string } | undefined> {
  const [row] = await db
    .update(emailVerificationTokens)
    .set({ usedAt: sql`now()`, updatedAt: sql`now()` })
    .where(
      and(
        eq(emailVerificationTokens.tokenHash, tokenHash),
        isNull(emailVerificationTokens.usedAt),
        sql`${emailVerificationTokens.expiresAt} > now()`,
      ),
    )
    .returning({ userId: emailVerificationTokens.userId });
  return row;
}

export async function markEmailVerified(db: DbOrTx, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ emailVerified: true, updatedAt: sql`now()` })
    .where(eq(users.id, userId));
}
