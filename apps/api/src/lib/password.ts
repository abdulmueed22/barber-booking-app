import bcrypt from 'bcrypt';
import { env } from '../config/env';

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, env.BCRYPT_COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

let dummyHash: Promise<string> | undefined;

/**
 * A hash to compare against when the email is unknown, so a failed login takes
 * about the same time whether or not the account exists.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash('dummy-password-for-timing', env.BCRYPT_COST);
  return dummyHash;
}
