import { describe, expect, it } from 'vitest';
import {
  ACTIVE_BOOKING_STATUSES,
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  SHOP_STATUSES,
  SHOP_STATUS_LABELS,
  USER_ROLES,
  USER_ROLE_LABELS,
  bookingStatusSchema,
  userRoleSchema,
} from './enums';

describe('shared enums', () => {
  it('every enum value has a label', () => {
    expect(Object.keys(BOOKING_STATUS_LABELS).sort()).toEqual([...BOOKING_STATUSES].sort());
    expect(Object.keys(SHOP_STATUS_LABELS).sort()).toEqual([...SHOP_STATUSES].sort());
    expect(Object.keys(USER_ROLE_LABELS).sort()).toEqual([...USER_ROLES].sort());
    expect(BOOKING_STATUS_LABELS.no_show).toBe('No-show');
  });

  it('ACTIVE_BOOKING_STATUSES is a subset of BOOKING_STATUSES', () => {
    for (const status of ACTIVE_BOOKING_STATUSES) expect(BOOKING_STATUSES).toContain(status);
  });

  it('Zod enum schemas accept known values and reject others', () => {
    expect(userRoleSchema.parse('barber')).toBe('barber');
    expect(userRoleSchema.safeParse('superuser').success).toBe(false);
    expect(bookingStatusSchema.safeParse('no_show').success).toBe(true);
  });
});
