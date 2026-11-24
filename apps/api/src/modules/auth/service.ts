import type {
  AuthUser,
  ChangePasswordBody,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from '@barber/shared';
import type { Logger } from 'pino';
import type { Db, DbOrTx } from '../../db/client';
import { env } from '../../config/env';
import { createEmailSender, type EmailSender } from '../../lib/email';
import { AppError } from '../../lib/errors';
import { getDummyHash, hashPassword, verifyPassword } from '../../lib/password';
import {
  REFRESH_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
  unauthorized,
} from '../../lib/tokens';
import { createDeliverResetLink, type DeliverResetLink } from './reset-link';
import * as repo from './repository';

/** A rotated refresh token still works this long, so parallel refreshes are not mistaken for theft. */
export const REFRESH_REUSE_INTERVAL_SEC = 30;

export type Session = { accessToken: string; refreshToken: string };
export type SessionResult = { user: AuthUser; session: Session };

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export type AuthServiceDeps = {
  db: Db;
  logger: Logger;
  /** Defaults to `createEmailSender(env)` (8.1). Tests pass a `MemoryEmailSender`. */
  emailSender?: EmailSender;
  /** Defaults to emailing the link through `emailSender`. */
  deliverResetLink?: DeliverResetLink;
  appUrl?: string;
};

const errorName = (error: unknown) => (error instanceof Error ? error.name : typeof error);

function isUniqueViolation(error: unknown, constraint: string): boolean {
  let current: unknown = error;
  for (let i = 0; i < 3 && current && typeof current === 'object'; i += 1) {
    const { code, constraint: name } = current as { code?: unknown; constraint?: unknown };
    if (code === '23505') return name === constraint;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function createAuthService({
  db,
  logger,
  emailSender,
  deliverResetLink,
  appUrl = env.APP_URL,
}: AuthServiceDeps) {
  const sender = emailSender ?? createEmailSender(env, logger);
  const sendResetLink = deliverResetLink ?? createDeliverResetLink(sender);

  /** Inserts a refresh token row and signs an access token for the user's current role. */
  async function issueSession(tx: DbOrTx, user: repo.PublicUserRow): Promise<Session> {
    const refreshToken = generateOpaqueToken();
    await repo.insertRefreshToken(tx, {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return { accessToken: signAccessToken({ id: user.id, role: user.role }), refreshToken };
  }

  async function register(body: RegisterBody): Promise<SessionResult> {
    const passwordHash = await hashPassword(body.password);
    try {
      return await db.transaction(async (tx) => {
        const user = await repo.insertUser(tx, {
          name: body.name,
          email: body.email,
          phone: body.phone,
          passwordHash,
          role: body.role,
        });
        return { user: repo.toAuthUser(user), session: await issueSession(tx, user) };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) {
        throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
      }
      throw error;
    }
  }

  async function login(body: LoginBody): Promise<SessionResult> {
    const found = await repo.findCredentialsByEmail(db, body.email);
    // Compare even for an unknown email, so timing does not reveal which emails exist.
    const ok = await verifyPassword(body.password, found?.passwordHash ?? (await getDummyHash()));
    if (!found || !ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    if (!found.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated');
    }
    const { passwordHash: _hash, ...user } = found;
    return db.transaction(async (tx) => {
      await repo.touchLastLogin(tx, user.id);
      return { user: repo.toAuthUser(user), session: await issueSession(tx, user) };
    });
  }

  /**
   * Rotates a refresh token (ARCHITECTURE §6, spec 2.1 rule 3). Any failure throws 401.
   * Reuse of a token rotated more than 30 s ago is treated as theft: every session of the user ends.
   */
  async function refresh(rawToken: string | undefined): Promise<SessionResult> {
    if (!rawToken) throw unauthorized();
    const outcome = await db.transaction(async (tx) => {
      const token = await repo.findRefreshTokenForUpdate(
        tx,
        hashToken(rawToken),
        REFRESH_REUSE_INTERVAL_SEC,
      );
      if (!token || token.isExpired) return { kind: 'invalid' as const };
      if (token.revokedAt) {
        // Ended without a successor (logout, password change or reset): dead, but not theft.
        // Treating it as theft would let a stale device log out the session that changed the password.
        if (token.replacedById === null) return { kind: 'invalid' as const };
        if (!token.inReuseInterval) {
          await repo.revokeAllForUser(tx, token.userId);
          return { kind: 'reused' as const, userId: token.userId };
        }
      }
      const user = await repo.findPublicUserById(tx, token.userId);
      if (!user || !user.isActive) {
        await repo.revokeAllForUser(tx, token.userId);
        return { kind: 'invalid' as const };
      }
      const refreshToken = generateOpaqueToken();
      const created = await repo.insertRefreshToken(tx, {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      });
      if (!token.revokedAt) await repo.markRotated(tx, token.id, created.id);
      const session = {
        accessToken: signAccessToken({ id: user.id, role: user.role }),
        refreshToken,
      };
      return { kind: 'ok' as const, result: { user: repo.toAuthUser(user), session } };
    });
    if (outcome.kind === 'reused') {
      logger.warn({ event: 'refresh_token_reuse', userId: outcome.userId }, 'Refresh token reused');
    }
    if (outcome.kind !== 'ok') throw unauthorized('Your session has ended. Please log in again.');
    return outcome.result;
  }

  async function logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const token = await repo.findRefreshTokenByHash(db, hashToken(rawToken));
    if (token && !token.revokedAt) await repo.revokeToken(db, token.id);
  }

  async function me(userId: string): Promise<AuthUser> {
    const user = await repo.findPublicUserById(db, userId);
    if (!user || !user.isActive) throw unauthorized();
    return repo.toAuthUser(user);
  }

  /**
   * Always resolves the same way, whether or not the email exists (no account enumeration).
   * Active users get a new 30-minute link; older unused links stop working.
   */
  async function forgotPassword(body: ForgotPasswordBody): Promise<void> {
    const found = await repo.findCredentialsByEmail(db, body.email);
    if (!found || !found.isActive) return;
    const token = generateOpaqueToken(32);
    await db.transaction(async (tx) => {
      await repo.invalidateResetTokens(tx, found.id);
      await repo.insertResetToken(tx, {
        userId: found.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      });
    });
    const url = new URL('/reset-password', appUrl);
    url.searchParams.set('token', token);
    // Not awaited (spec 8.1 rule 6): the response time no longer depends on mail delivery.
    void sendResetLink({ to: found.email, name: found.name, url: url.toString() }).catch(
      (error: unknown) => {
        logger.error(
          { event: 'password_reset_email_failed', userId: found.id, err: errorName(error) },
          'Password reset email failed',
        );
      },
    );
  }

  /** Uses a reset link once, sets the new password and logs the user out everywhere. */
  async function resetPassword(body: ResetPasswordBody): Promise<void> {
    const passwordHash = await hashPassword(body.password);
    const ok = await db.transaction(async (tx) => {
      const consumed = await repo.consumeResetToken(tx, hashToken(body.token));
      if (!consumed) return false;
      await repo.updatePassword(tx, consumed.userId, passwordHash);
      await repo.revokeAllForUser(tx, consumed.userId);
      return true;
    });
    if (!ok) {
      throw new AppError(400, 'RESET_TOKEN_INVALID', 'This reset link is invalid or has expired');
    }
  }

  /**
   * Changes the password of the logged-in user (spec 3.9). Every other session ends;
   * this one gets a fresh refresh token so the user stays logged in here.
   */
  async function changePassword(userId: string, body: ChangePasswordBody): Promise<Session> {
    const found = await repo.findPasswordHashById(db, userId);
    if (!found || !found.isActive) throw unauthorized();
    if (!(await verifyPassword(body.currentPassword, found.passwordHash))) {
      throw new AppError(400, 'WRONG_PASSWORD', 'Your current password is incorrect', {
        formErrors: [],
        fieldErrors: { currentPassword: ['Your current password is incorrect'] },
      });
    }
    const passwordHash = await hashPassword(body.newPassword);
    return db.transaction(async (tx) => {
      await repo.updatePassword(tx, userId, passwordHash);
      await repo.revokeAllForUser(tx, userId);
      const user = await repo.findPublicUserById(tx, userId);
      if (!user) throw unauthorized();
      return issueSession(tx, user);
    });
  }

  return {
    register,
    login,
    refresh,
    logout,
    me,
    forgotPassword,
    resetPassword,
    changePassword,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
