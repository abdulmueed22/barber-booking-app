import type {
  AuthUser,
  ChangePasswordBody,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  UpdateProfileBody,
  VerifyEmailBody,
} from '@barber/shared';
import type { Logger } from 'pino';
import type { Db, DbOrTx } from '../../db/client';
import { env } from '../../config/env';
import { createEmailSender, type EmailSender } from '../../lib/email';
import { AppError } from '../../lib/errors';
import type { GoogleProfile } from '../../lib/google-oauth';
import { getDummyHash, hashPassword, verifyPassword } from '../../lib/password';
import {
  REFRESH_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
  unauthorized,
} from '../../lib/tokens';
import { verifyEmail as verifyEmailTemplate } from '../notifications/templates/auth';
import { createDeliverResetLink, type DeliverResetLink } from './reset-link';
import * as repo from './repository';

/** A rotated refresh token still works this long, so parallel refreshes are not mistaken for theft. */
export const REFRESH_REUSE_INTERVAL_SEC = 30;

export type Session = { accessToken: string; refreshToken: string };
export type SessionResult = { user: AuthUser; session: Session };

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
export const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/** Why a Google sign-in was refused; the callback turns it into `/login?error=…` (task 11.6). */
export type GoogleRefusal =
  'google_email_unverified' | 'google_admin' | 'account_disabled' | 'google_failed';

export class GoogleSignInRefused extends Error {
  override name = 'GoogleSignInRefused';
  constructor(
    public readonly reason: GoogleRefusal,
    /** Set for an admin refusal, so the log line can name the account (spec 11.6 rule 5). */
    public readonly userId?: string,
  ) {
    super(reason);
  }
}

export type GoogleSignInResult = SessionResult & { outcome: 'signed_in' | 'linked' | 'created' };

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

  /** Replaces the user's unused verification links with a new one and returns its raw token. */
  async function issueVerifyToken(tx: DbOrTx, userId: string): Promise<string> {
    const token = generateOpaqueToken(32);
    await repo.invalidateVerifyTokens(tx, userId);
    await repo.insertVerifyToken(tx, {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
    });
    return token;
  }

  /** Emails the verification link without awaiting it (spec 2.6 rule 2); a failure is only logged. */
  function sendVerifyLink(user: { id: string; name: string; email: string }, token: string): void {
    const url = new URL('/verify-email', appUrl);
    url.searchParams.set('token', token);
    void Promise.resolve()
      .then(() =>
        sender.send({
          to: user.email,
          ...verifyEmailTemplate({ name: user.name, url: url.toString() }),
        }),
      )
      .catch((error: unknown) => {
        logger.error(
          { event: 'verify_email_failed', userId: user.id, err: errorName(error) },
          'Verification email failed',
        );
      });
  }

  async function register(body: RegisterBody): Promise<SessionResult> {
    const passwordHash = await hashPassword(body.password);
    let created: { result: SessionResult; verifyToken: string };
    try {
      created = await db.transaction(async (tx) => {
        const user = await repo.insertUser(tx, {
          name: body.name,
          email: body.email,
          phone: body.phone,
          passwordHash,
          role: body.role,
        });
        const verifyToken = await issueVerifyToken(tx, user.id);
        return {
          result: { user: repo.toAuthUser(user), session: await issueSession(tx, user) },
          verifyToken,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) {
        throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
      }
      throw error;
    }
    // After commit, so the link never points at a rolled-back token.
    sendVerifyLink(created.result.user, created.verifyToken);
    return created.result;
  }

  /** `POST /auth/verify-email`: consumes the link and marks the email verified in one transaction. */
  async function verifyEmail(body: VerifyEmailBody): Promise<void> {
    const ok = await db.transaction(async (tx) => {
      const consumed = await repo.consumeVerifyToken(tx, hashToken(body.token));
      if (!consumed) return false;
      await repo.markEmailVerified(tx, consumed.userId);
      return true;
    });
    if (!ok) {
      throw new AppError(
        400,
        'VERIFY_TOKEN_INVALID',
        'This verification link is invalid or has expired',
      );
    }
  }

  /** `POST /auth/resend-verification`: old links stop working, a new one is emailed. */
  async function resendVerification(userId: string): Promise<void> {
    const user = await repo.findPublicUserById(db, userId);
    if (!user || !user.isActive) throw unauthorized();
    if (user.emailVerified) {
      throw new AppError(409, 'ALREADY_VERIFIED', 'Your email is already verified');
    }
    const token = await db.transaction((tx) => issueVerifyToken(tx, user.id));
    sendVerifyLink(user, token);
  }

  async function login(body: LoginBody): Promise<SessionResult> {
    const found = await repo.findCredentialsByEmail(db, body.email);
    // Compare even for an unknown email, so timing does not reveal which emails exist.
    // A Google-only account has no password: same answer as a wrong one, no hint (task 11.6).
    const ok = await verifyPassword(body.password, found?.passwordHash ?? (await getDummyHash()));
    if (found && found.passwordHash === null) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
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

  /** `PATCH /auth/me` (task 11.7). The id comes from the session, never the body. */
  async function updateProfile(userId: string, body: UpdateProfileBody): Promise<AuthUser> {
    const user = await repo.updateProfile(db, userId, { name: body.name, phone: body.phone });
    if (!user) throw unauthorized();
    return repo.toAuthUser(user);
  }

  /**
   * Always resolves the same way, whether or not the email exists (no account enumeration).
   * Active users get a new 30-minute link; older unused links stop working.
   */
  /**
   * Google sign-in (task 11.6, spec rule 3): the Google id first, then a verified email links the existing account,
   * else a new customer or barber. Admins never sign in with Google (spec §6 Q7).
   */
  async function googleSignIn(
    profile: GoogleProfile,
    role: 'customer' | 'barber',
  ): Promise<GoogleSignInResult> {
    if (!profile.emailVerified) throw new GoogleSignInRefused('google_email_unverified');
    const attempt = () =>
      db.transaction(async (tx) => {
        let outcome: GoogleSignInResult['outcome'] = 'signed_in';
        let user: repo.PublicUserRow | undefined = await repo.findUserByGoogleSub(tx, profile.sub);
        if (!user) {
          const byEmail = await repo.findUserByEmailForUpdate(tx, profile.email);
          if (byEmail?.googleSub && byEmail.googleSub !== profile.sub) {
            // The email belongs to an account linked to another Google id.
            throw new GoogleSignInRefused('google_failed');
          }
          if (byEmail) {
            if (byEmail.role === 'admin') throw new GoogleSignInRefused('google_admin', byEmail.id);
            if (!byEmail.isActive) throw new GoogleSignInRefused('account_disabled');
            // Unverified local account: whoever set its password never proved they own the email. Google just
            // did, so the password and every session of that row end (pre-registration takeover; Phase 11 review).
            const unverified = !byEmail.emailVerified;
            user = await repo.linkGoogleAccount(tx, byEmail.id, profile, {
              clearPassword: unverified,
            });
            if (unverified) await repo.revokeAllForUser(tx, byEmail.id);
            outcome = 'linked';
          } else {
            user = await repo.insertGoogleUser(tx, {
              name: profile.name,
              email: profile.email,
              role,
              googleSub: profile.sub,
              avatarUrl: profile.picture,
            });
            outcome = 'created';
          }
        }
        if (user.role === 'admin') throw new GoogleSignInRefused('google_admin', user.id);
        if (!user.isActive) throw new GoogleSignInRefused('account_disabled');
        await repo.touchLastLogin(tx, user.id);
        return { user: repo.toAuthUser(user), session: await issueSession(tx, user), outcome };
      });
    try {
      return await attempt();
    } catch (error) {
      // Two first sign-ins at once: the loser hits the unique email or Google id; the retry finds the row.
      if (
        isUniqueViolation(error, 'users_email_unique') ||
        isUniqueViolation(error, 'users_google_sub_unique')
      ) {
        return attempt();
      }
      throw error;
    }
  }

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
    if (found.passwordHash === null) {
      throw new AppError(400, 'NO_PASSWORD', 'This account signs in with Google', {
        formErrors: ['This account signs in with Google. Use "Forgot password" to add a password.'],
        fieldErrors: {},
      });
    }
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
    updateProfile,
    googleSignIn,
    forgotPassword,
    resetPassword,
    changePassword,
    verifyEmail,
    resendVerification,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
