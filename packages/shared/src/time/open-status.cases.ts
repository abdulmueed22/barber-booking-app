import type { ShopHoursDay } from '../types/barber';
import type { ShopClosure } from '../types/public';
import type { OpenStatus } from './open-status';

/**
 * One fixture table for both open-now implementations: the TypeScript `openStatus` (shared unit test)
 * and the SQL filter in the API (`open-now.db.test.ts`). Dates: 2026-11-16 is a Monday.
 * Asia/Karachi is UTC+5 all year.
 */
export type OpenStatusCase = {
  name: string;
  hours: ShopHoursDay[];
  /** Shop-wide time off. */
  closures: ShopClosure[];
  /** Time off of one staff member; must never close the shop. */
  staffClosures: ShopClosure[];
  timezone: string;
  now: string;
  expected: OpenStatus;
};

/** Monday–Saturday 10:00–20:00, Sunday closed. */
export const STANDARD_HOURS: ShopHoursDay[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
  weekday === 0
    ? { weekday, isClosed: true, opensAt: null, closesAt: null }
    : { weekday, isClosed: false, opensAt: '10:00', closesAt: '20:00' },
);

const ALL_CLOSED: ShopHoursDay[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  isClosed: true,
  opensAt: null,
  closesAt: null,
}));

const base = { hours: STANDARD_HOURS, closures: [], staffClosures: [], timezone: 'Asia/Karachi' };

export const OPEN_STATUS_CASES: OpenStatusCase[] = [
  {
    ...base,
    name: 'open inside hours',
    now: '2026-11-18T07:00:00Z', // Wed 12:00
    expected: { isOpen: true, closesAt: '20:00' },
  },
  {
    ...base,
    name: 'closed before opening',
    now: '2026-11-18T04:30:00Z', // Wed 09:30
    expected: { isOpen: false, reason: 'before_open', next: { weekday: 3, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'closed at exactly closes_at',
    now: '2026-11-18T15:00:00Z', // Wed 20:00
    expected: { isOpen: false, reason: 'after_close', next: { weekday: 4, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'closed weekday',
    now: '2026-11-22T07:00:00Z', // Sun 12:00
    expected: { isOpen: false, reason: 'closed_today', next: { weekday: 1, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'shop time off closes it',
    now: '2026-11-18T07:00:00Z', // Wed 12:00, time off 11:00–14:00
    closures: [
      { startsAt: '2026-11-18T06:00:00Z', endsAt: '2026-11-18T09:00:00Z', reason: 'Prayer' },
    ],
    expected: { isOpen: false, reason: 'time_off', next: { weekday: 3, opensAt: '14:00' } },
  },
  {
    ...base,
    name: 'staff time off does not',
    now: '2026-11-18T07:00:00Z',
    staffClosures: [
      { startsAt: '2026-11-18T06:00:00Z', endsAt: '2026-11-18T09:00:00Z', reason: null },
    ],
    expected: { isOpen: true, closesAt: '20:00' },
  },
  {
    ...base,
    name: 'closes early for later shop time off',
    now: '2026-11-18T07:00:00Z', // Wed 12:00, time off 15:00–17:00
    closures: [{ startsAt: '2026-11-18T10:00:00Z', endsAt: '2026-11-18T12:00:00Z', reason: null }],
    expected: { isOpen: true, closesAt: '15:00' },
  },
  {
    ...base,
    name: 'uses shop time zone not server zone',
    now: '2026-11-18T19:30:00Z', // Wed 19:30 UTC is Thu 00:30 in Karachi
    expected: { isOpen: false, reason: 'before_open', next: { weekday: 4, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'next opening skips closed Sunday',
    now: '2026-11-21T16:00:00Z', // Sat 21:00
    expected: { isOpen: false, reason: 'after_close', next: { weekday: 1, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'next opening skips a fully closed day',
    now: '2026-11-18T16:00:00Z', // Wed 21:00, Thu fully under time off
    closures: [
      { startsAt: '2026-11-19T00:00:00Z', endsAt: '2026-11-19T18:00:00Z', reason: 'Holiday' },
    ],
    expected: { isOpen: false, reason: 'after_close', next: { weekday: 5, opensAt: '10:00' } },
  },
  {
    ...base,
    name: 'next is null when every day is closed',
    hours: ALL_CLOSED,
    now: '2026-11-18T07:00:00Z',
    expected: { isOpen: false, reason: 'closed_today', next: null },
  },
];
