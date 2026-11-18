import { describe, expect, it } from 'vitest';
import { OPEN_STATUS_CASES, STANDARD_HOURS } from './open-status.cases';
import { localParts, openStatus } from './open-status';

describe('openStatus', () => {
  for (const c of OPEN_STATUS_CASES) {
    it(c.name, () => {
      // Staff time off is never passed in: it must not matter.
      expect(openStatus(c.hours, c.closures, c.timezone, new Date(c.now))).toEqual(c.expected);
    });
  }

  it('works for a zone with a different offset', () => {
    // 07:00 UTC is 08:00 in London in winter (UTC+0) → before opening.
    const status = openStatus(
      STANDARD_HOURS,
      [],
      'Europe/London',
      new Date('2026-11-18T07:00:00Z'),
    );
    expect(status).toEqual({
      isOpen: false,
      reason: 'before_open',
      next: { weekday: 3, opensAt: '10:00' },
    });
  });

  it('localParts gives weekday and minutes in the zone', () => {
    expect(localParts(new Date('2026-11-18T19:30:00Z'), 'Asia/Karachi')).toMatchObject({
      weekday: 4,
      minutes: 30,
      day: 19,
    });
  });
});
