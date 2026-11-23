import { z } from 'zod';
import { BARBER_BOOKINGS_PAGE_LIMIT, BARBER_CANCEL_REASON_MIN } from '../booking/constants';
import { BOOKING_STATUSES, bookingStatusSchema } from '../enums';
import { bookingNoteSchema, serviceIdListSchema } from './booking';
import { isoDateSchema, isoDateTimeSchema, uuidSchema } from './common';
import { MAX_PAGE_LIMIT } from './pagination';

/** Request schemas of the barber booking routes (Phase 6). */

const allUnique = (values: readonly string[]) => new Set(values).size === values.length;

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** Comma list of statuses, e.g. `pending,confirmed`. */
export const bookingStatusListSchema = z
  .string()
  .transform((value) => value.split(',').filter(Boolean))
  .pipe(
    z
      .array(bookingStatusSchema)
      .min(1, 'Pick at least one status')
      .max(BOOKING_STATUSES.length)
      .refine(allUnique, 'Each status once'),
  );

export const BARBER_BOOKING_SORTS = ['starts_at', '-starts_at'] as const;
export type BarberBookingSort = (typeof BARBER_BOOKING_SORTS)[number];

/** `GET /barber/bookings`. `from`/`to` are shop-local dates, both inclusive. */
export const barberBookingsQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    status: bookingStatusListSchema.optional(),
    staffId: uuidSchema.optional(),
    q: z.string().trim().min(2, 'Type at least 2 characters').max(100).optional(),
    sort: z.enum(BARBER_BOOKING_SORTS).default('starts_at'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(BARBER_BOOKINGS_PAGE_LIMIT),
  })
  .strict()
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: 'End date is before start date',
  })
  .refine((v) => !v.from || !v.to || daysBetween(v.from, v.to) <= 366, {
    path: ['to'],
    message: 'Pick at most one year',
  });
export type BarberBookingsQuery = z.output<typeof barberBookingsQuerySchema>;

export const CALENDAR_VIEWS = ['day', 'week'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

/** `GET /barber/bookings/calendar`. Week view snaps to the Monday of `date`'s week. */
export const barberCalendarQuerySchema = z
  .object({ date: isoDateSchema, view: z.enum(CALENDAR_VIEWS).default('day') })
  .strict();
export type BarberCalendarQuery = z.output<typeof barberCalendarQuerySchema>;

/** `POST /barber/bookings/:id/cancel`. The customer sees the reason (FR-BOOK-06). */
export const barberCancelSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(BARBER_CANCEL_REASON_MIN, 'Tell the customer why (at least 3 characters)')
      .max(500, 'Use at most 500 characters'),
  })
  .strict();
export type BarberCancelInput = z.input<typeof barberCancelSchema>;
export type BarberCancelBody = z.output<typeof barberCancelSchema>;

/** `POST /barber/bookings/walk-in`. No customer account; `staffId: null` = first free barber. */
export const createWalkInSchema = z
  .object({
    serviceIds: serviceIdListSchema,
    staffId: uuidSchema.nullable().default(null),
    startsAt: isoDateTimeSchema,
    walkInName: z.string().trim().max(100, 'Use at most 100 characters').optional(),
    note: bookingNoteSchema.optional(),
  })
  .strict();
export type CreateWalkInInput = z.input<typeof createWalkInSchema>;
export type CreateWalkInBody = z.output<typeof createWalkInSchema>;
