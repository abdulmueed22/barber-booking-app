import type { AuthUser, LoginBody, RegisterBody } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db, DbOrTx } from '../../db/client';
import { AppError } from '../../lib/errors';
import { getDummyHash, hashPassword, verifyPassword } from '../../lib/password';
import {
  REFRESH_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
  unauthorized,
} from '../../lib/tokens';
import * as repo from './repository';

/** A rotated refresh token still works this long, so parallel refreshes are not mistaken for theft. */
export const REFRESH_REUSE_INTERVAL_SEC = 30;

export type Session = { accessToken: string; refreshToken: string };
export type SessionResult = { user: AuthUser; session: Session };

export type AuthServiceDeps = { db: Db; logger: Logger };

function isUniqueViolation(error: unknown, constraint: string): boolean {
  let current: unknown = error;
  for (let i = 0; i < 3 && current && typeof current === 'object'; i += 1) {
    const { code, constraint: name } = current as { code?: unknown; constraint?: unknown };
    if (code === '23505') return name === constraint;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function createAuthService({ db, logger }: AuthServiceDeps) {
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
      if (token.revokedAt && !token.inReuseInterval) {
        await repo.revokeAllForUser(tx, token.userId);
        return { kind: 'reused' as const, userId: token.userId };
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

  return { register, login, refresh, logout, me };
}

export type AuthService = ReturnType<typeof createAuthService>;
