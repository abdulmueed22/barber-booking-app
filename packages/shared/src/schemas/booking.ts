import { z } from 'zod';
import { MAX_SERVICES_PER_BOOKING } from '../booking/constants';
import { isoDateSchema, isoDateTimeSchema, uuidSchema } from './common';
import { MAX_PAGE_LIMIT } from './pagination';

/** Request schemas of the slots and booking routes (Phase 5). */

const allUnique = (ids: readonly string[]) => new Set(ids).size === ids.length;

export const serviceIdListSchema = z
  .array(uuidSchema)
  .min(1, 'Pick at least one service')
  .max(MAX_SERVICES_PER_BOOKING, `Pick at most ${MAX_SERVICES_PER_BOOKING} services`)
  .refine(allUnique, 'Each service once');

/** `GET /shops/:id/slots?date=&serviceIds=a,b&staffId=`. Omitting `staffId` means any staff. */
export const slotsQuerySchema = z
  .object({
    date: isoDateSchema,
    serviceIds: z
      .string()
      .transform((value) => value.split(',').filter(Boolean))
      .pipe(serviceIdListSchema),
    staffId: uuidSchema.optional(),
  })
  .strict();
export type SlotsQuery = z.output<typeof slotsQuerySchema>;

/** `GET /bookings/:id/slots`: the services come from the booking being moved. */
export const rescheduleSlotsQuerySchema = z
  .object({ date: isoDateSchema, staffId: uuidSchema.optional() })
  .strict();
export type RescheduleSlotsQuery = z.output<typeof rescheduleSlotsQuerySchema>;

export const bookingNoteSchema = z.string().trim().max(500, 'Use at most 500 characters');

export const createBookingSchema = z
  .object({
    shopId: uuidSchema,
    serviceIds: serviceIdListSchema,
    /** Null = any available barber. */
    staffId: uuidSchema.nullable().default(null),
    startsAt: isoDateTimeSchema,
    note: bookingNoteSchema.optional(),
  })
  .strict();
export type CreateBookingInput = z.input<typeof createBookingSchema>;
export type CreateBookingBody = z.output<typeof createBookingSchema>;

export const cancelBookingSchema = z
  .object({ reason: z.string().trim().max(500, 'Use at most 500 characters').optional() })
  .strict();
export type CancelBookingBody = z.output<typeof cancelBookingSchema>;

export const rescheduleBookingSchema = z
  .object({ startsAt: isoDateTimeSchema, staffId: uuidSchema.nullable().default(null) })
  .strict();
export type RescheduleBookingBody = z.output<typeof rescheduleBookingSchema>;

export const BOOKING_TABS = ['upcoming', 'past'] as const;
export type BookingTab = (typeof BOOKING_TABS)[number];

export const myBookingsQuerySchema = z
  .object({
    tab: z.enum(BOOKING_TABS).default('upcoming'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(10),
  })
  .strict();
export type MyBookingsQuery = z.output<typeof myBookingsQuerySchema>;

export const bookingIdParamsSchema = z.object({ id: uuidSchema });
export type BookingIdParams = z.output<typeof bookingIdParamsSchema>;
