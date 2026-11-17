import { z } from 'zod';

/**
 * Field-level building blocks. Each route's request schema (in its phase) composes these,
 * and React Hook Form uses the same schemas in the browser.
 */

export const uuidSchema = z.uuid();

const EMAIL_MESSAGE = 'Enter a valid email address';

export const emailSchema = z
  .string(EMAIL_MESSAGE)
  .trim()
  .toLowerCase()
  .max(254, EMAIL_MESSAGE)
  .pipe(z.email(EMAIL_MESSAGE));

const PASSWORD_MESSAGE = 'Use 8–72 characters with at least one letter and one number';

/** 72 characters is bcrypt's input limit. */
export const passwordSchema = z
  .string(PASSWORD_MESSAGE)
  .min(8, PASSWORD_MESSAGE)
  .max(72, PASSWORD_MESSAGE)
  .regex(/[A-Za-z]/, PASSWORD_MESSAGE)
  .regex(/[0-9]/, PASSWORD_MESSAGE);

export const personNameSchema = z
  .string('Enter your name')
  .trim()
  .min(2, 'Enter at least 2 characters')
  .max(100, 'Use at most 100 characters');

/** Strips spaces and dashes, then accepts 10–15 digits with an optional leading `+`. */
export const phoneSchema = z
  .string('Enter a valid phone number')
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^\+?[0-9]{10,15}$/, 'Enter a valid phone number'));

export const slugSchema = z
  .string()
  .max(140)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single dashes');

const MAX_MONEY = 99_999_999.99;

/** PKR amount, `numeric(10,2)`. Accepts numbers and numeric strings (pg returns numeric as text). */
export const moneySchema = z.coerce
  .number()
  .min(0)
  .max(MAX_MONEY)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, {
    message: 'Use at most 2 decimal places',
  });

export const durationMinSchema = z
  .number()
  .int()
  .min(5)
  .max(480)
  .multipleOf(5, 'Duration must be a multiple of 5 minutes');

export const ratingSchema = z.number().int().min(1).max(5);

/** 0 = Sunday … 6 = Saturday (same as JS `Date#getDay`). */
export const weekdaySchema = z.number().int().min(0).max(6);

export const timeOfDaySchema = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Use HH:mm (00:00–23:59)');

export const isoDateSchema = z.iso.date();

export const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const latitudeSchema = z.coerce.number().min(-90).max(90);

export const longitudeSchema = z.coerce.number().min(-180).max(180);

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const DEFAULT_TIMEZONE = 'Asia/Karachi';

export const timezoneSchema = z
  .string()
  .min(1)
  .refine(isValidTimeZone, { message: 'Unknown time zone' })
  .default(DEFAULT_TIMEZONE);
