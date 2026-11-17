import { describe, expect, it } from 'vitest';
import {
  durationMinSchema,
  emailSchema,
  isoDateSchema,
  isoDateTimeSchema,
  latitudeSchema,
  longitudeSchema,
  moneySchema,
  passwordSchema,
  personNameSchema,
  phoneSchema,
  ratingSchema,
  slugSchema,
  timeOfDaySchema,
  timezoneSchema,
  uuidSchema,
  weekdaySchema,
} from './common';
import { paginationQuerySchema } from './pagination';

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('uuidSchema', () => {
  it('accepts a uuid and rejects other strings', () => {
    expect(ok(uuidSchema, '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e')).toBe(true);
    expect(ok(uuidSchema, 'not-a-uuid')).toBe(false);
  });
});

describe('emailSchema', () => {
  it('trims and lowercases', () => {
    expect(emailSchema.parse('  Ali@Example.COM ')).toBe('ali@example.com');
  });

  it('rejects invalid and overlong emails', () => {
    expect(ok(emailSchema, 'ali@')).toBe(false);
    expect(ok(emailSchema, `${'a'.repeat(250)}@x.com`)).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('accepts 8–72 characters with a letter and a digit', () => {
    expect(ok(passwordSchema, 'abcdefg1')).toBe(true);
    expect(ok(passwordSchema, `a1${'x'.repeat(70)}`)).toBe(true);
  });

  it('rejects short, 73-character, letter-only and digit-only passwords', () => {
    expect(ok(passwordSchema, 'abc123')).toBe(false);
    expect(ok(passwordSchema, `a1${'x'.repeat(71)}`)).toBe(false);
    expect(ok(passwordSchema, 'abcdefgh')).toBe(false);
    expect(ok(passwordSchema, '12345678')).toBe(false);
  });

  it('uses one friendly message', () => {
    const result = passwordSchema.safeParse('short');
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      'Use 8–72 characters with at least one letter and one number',
    );
  });
});

describe('personNameSchema', () => {
  it('trims and enforces 2–100 characters', () => {
    expect(personNameSchema.parse('  Ali  ')).toBe('Ali');
    expect(ok(personNameSchema, ' A ')).toBe(false);
    expect(ok(personNameSchema, 'x'.repeat(101))).toBe(false);
  });
});

describe('phoneSchema', () => {
  it('strips spaces and dashes', () => {
    expect(phoneSchema.parse('+92 300-123 4567')).toBe('+923001234567');
    expect(phoneSchema.parse('0300 1234567')).toBe('03001234567');
  });

  it('rejects letters and too few digits', () => {
    expect(ok(phoneSchema, '12345')).toBe(false);
    expect(ok(phoneSchema, '+92 300 abc 4567')).toBe(false);
  });
});

describe('slugSchema', () => {
  it('accepts kebab-case and rejects other shapes', () => {
    expect(ok(slugSchema, 'fade-studio-2')).toBe(true);
    expect(ok(slugSchema, 'Fade-Studio')).toBe(false);
    expect(ok(slugSchema, 'fade--studio')).toBe(false);
    expect(ok(slugSchema, '-fade')).toBe(false);
  });
});

describe('moneySchema', () => {
  it('accepts numbers and numeric strings with up to 2 decimals', () => {
    expect(moneySchema.parse('1500.50')).toBe(1500.5);
    expect(moneySchema.parse(0)).toBe(0);
    expect(moneySchema.parse(0.07)).toBe(0.07);
  });

  it('rejects 3 decimals, negatives and amounts above numeric(10,2)', () => {
    expect(ok(moneySchema, 10.005)).toBe(false);
    expect(ok(moneySchema, -1)).toBe(false);
    expect(ok(moneySchema, 100_000_000)).toBe(false);
  });
});

describe('durationMinSchema', () => {
  it('accepts multiples of 5 between 5 and 480', () => {
    expect(ok(durationMinSchema, 5)).toBe(true);
    expect(ok(durationMinSchema, 480)).toBe(true);
  });

  it('rejects other values', () => {
    expect(ok(durationMinSchema, 0)).toBe(false);
    expect(ok(durationMinSchema, 7)).toBe(false);
    expect(ok(durationMinSchema, 485)).toBe(false);
  });
});

describe('ratingSchema', () => {
  it('accepts integers 1–5 only', () => {
    expect(ok(ratingSchema, 1)).toBe(true);
    expect(ok(ratingSchema, 5)).toBe(true);
    expect(ok(ratingSchema, 0)).toBe(false);
    expect(ok(ratingSchema, 4.5)).toBe(false);
  });
});

describe('weekdaySchema', () => {
  it('accepts 0–6 (0 = Sunday)', () => {
    expect(ok(weekdaySchema, 0)).toBe(true);
    expect(ok(weekdaySchema, 6)).toBe(true);
    expect(ok(weekdaySchema, 7)).toBe(false);
  });
});

describe('timeOfDaySchema', () => {
  it('accepts HH:mm from 00:00 to 23:59', () => {
    expect(ok(timeOfDaySchema, '00:00')).toBe(true);
    expect(ok(timeOfDaySchema, '23:59')).toBe(true);
    expect(ok(timeOfDaySchema, '24:00')).toBe(false);
    expect(ok(timeOfDaySchema, '9:00')).toBe(false);
  });
});

describe('isoDateSchema and isoDateTimeSchema', () => {
  it('accept ISO dates and offset date-times', () => {
    expect(ok(isoDateSchema, '2026-11-17')).toBe(true);
    expect(ok(isoDateSchema, '2026-02-30')).toBe(false);
    expect(ok(isoDateTimeSchema, '2026-11-17T09:00:00Z')).toBe(true);
    expect(ok(isoDateTimeSchema, '2026-11-17T14:00:00+05:00')).toBe(true);
    expect(ok(isoDateTimeSchema, '2026-11-17')).toBe(false);
  });
});

describe('latitudeSchema and longitudeSchema', () => {
  it('coerce and range-check coordinates', () => {
    expect(latitudeSchema.parse('31.5204')).toBe(31.5204);
    expect(ok(latitudeSchema, 91)).toBe(false);
    expect(longitudeSchema.parse(74.3487)).toBe(74.3487);
    expect(ok(longitudeSchema, -181)).toBe(false);
  });
});

describe('timezoneSchema', () => {
  it('accepts IANA zones, defaults to Asia/Karachi and rejects unknown zones', () => {
    expect(timezoneSchema.parse('Asia/Karachi')).toBe('Asia/Karachi');
    expect(timezoneSchema.parse(undefined)).toBe('Asia/Karachi');
    expect(ok(timezoneSchema, 'Mars/Olympus')).toBe(false);
  });
});

describe('paginationQuerySchema', () => {
  it('defaults to page 1, limit 20 and coerces query strings', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuerySchema.parse({ page: '3', limit: '50' })).toEqual({ page: 3, limit: 50 });
  });

  it('rejects a limit above 50 and a page below 1', () => {
    expect(ok(paginationQuerySchema, { limit: '51' })).toBe(false);
    expect(ok(paginationQuerySchema, { page: '0' })).toBe(false);
  });
});
