import { z } from 'zod';
import {
  isoDateSchema,
  isoDateTimeSchema,
  timeOfDaySchema,
  uuidSchema,
  weekdaySchema,
} from './common';

const DAY_MS = 24 * 60 * 60 * 1000;
export const TIME_OFF_MAX_DAYS = 90;

/** One weekday of opening hours, shop-local `HH:mm`. Closing after midnight is not supported. */
export const shopHoursDaySchema = z
  .object({
    weekday: weekdaySchema,
    isClosed: z.boolean(),
    opensAt: timeOfDaySchema.nullable(),
    closesAt: timeOfDaySchema.nullable(),
  })
  .strict()
  .superRefine((day, ctx) => {
    if (day.isClosed) {
      if (day.opensAt !== null || day.closesAt !== null) {
        ctx.addIssue({ code: 'custom', path: ['opensAt'], message: 'A closed day has no times' });
      }
      return;
    }
    if (day.opensAt === null) {
      ctx.addIssue({ code: 'custom', path: ['opensAt'], message: 'Enter the opening time' });
    }
    if (day.closesAt === null) {
      ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Enter the closing time' });
    }
    if (day.opensAt !== null && day.closesAt !== null && day.closesAt <= day.opensAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['closesAt'],
        message: 'Closing time must be after opening time',
      });
    }
  });

export const putShopHoursSchema = z
  .object({ hours: z.array(shopHoursDaySchema).length(7, 'Send all 7 days') })
  .strict()
  .refine((body) => new Set(body.hours.map((d) => d.weekday)).size === 7, {
    message: 'Send each weekday exactly once',
    path: ['hours'],
  });

export type ShopHoursDayInput = z.input<typeof shopHoursDaySchema>;
export type PutShopHoursBody = z.output<typeof putShopHoursSchema>;

export const createTimeOffSchema = z
  .object({
    /** Null = the whole shop is closed. */
    staffId: uuidSchema.nullable().default(null),
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    reason: z.string().trim().max(200, 'Use at most 200 characters').optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const start = Date.parse(value.startsAt);
    const end = Date.parse(value.endsAt);
    if (end <= start) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'End must be after start' });
    } else if (end - start > TIME_OFF_MAX_DAYS * DAY_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: `Time off can be at most ${TIME_OFF_MAX_DAYS} days`,
      });
    }
  });

export type CreateTimeOffInput = z.input<typeof createTimeOffSchema>;
export type CreateTimeOffBody = z.output<typeof createTimeOffSchema>;

/** `GET /barber/time-off?from=&to=`: shop-local dates. Without them, upcoming entries only. */
export const timeOffQuerySchema = z
  .object({ from: isoDateSchema.optional(), to: isoDateSchema.optional() })
  .strict();
export type TimeOffQuery = z.output<typeof timeOffQuerySchema>;

export const idParamsSchema = z.object({ id: uuidSchema });
export type IdParams = z.output<typeof idParamsSchema>;
