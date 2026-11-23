import type { BarberCalendarDay } from '@barber/shared';
import { describe, expect, it } from 'vitest';
import {
  cellAt,
  gridBounds,
  layoutColumn,
  minutesOnDay,
  minutesSinceMidnight,
  rangeLabel,
  shiftDate,
  weekDays,
} from './calendar-layout';

const TZ = 'Asia/Karachi';
const open = (date: string, opensAt = '10:00', closesAt = '20:00'): BarberCalendarDay => ({
  date,
  isClosed: false,
  opensAt,
  closesAt,
});
const closed = (date: string): BarberCalendarDay => ({
  date,
  isClosed: true,
  opensAt: null,
  closesAt: null,
});

describe('calendar layout', () => {
  it('top and height come from shop-local minutes', () => {
    // 05:30 UTC = 10:30 in Karachi.
    expect(minutesSinceMidnight('2030-01-07T05:30:00Z', TZ)).toBe(630);
    const [block] = layoutColumn([{ id: 'a', startMin: 630, endMin: 675 }], 600);
    expect(block).toEqual({ id: 'a', top: 48, height: 72, lane: 0, lanes: 1 });
  });

  it('two overlapping blocks get two lanes', () => {
    const laid = layoutColumn(
      [
        { id: 'a', startMin: 600, endMin: 660 },
        { id: 'b', startMin: 630, endMin: 690 },
        { id: 'c', startMin: 720, endMin: 750 },
      ],
      600,
    );
    expect(laid.map((l) => [l.id, l.lane, l.lanes])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 1],
    ]);
  });

  it('a block ending where the next starts shares no lane', () => {
    const laid = layoutColumn(
      [
        { id: 'a', startMin: 600, endMin: 630 },
        { id: 'b', startMin: 630, endMin: 660 },
      ],
      600,
    );
    expect(laid.every((l) => l.lanes === 1 && l.lane === 0)).toBe(true);
  });

  it('reuses a freed lane inside one cluster', () => {
    const laid = layoutColumn(
      [
        { id: 'long', startMin: 600, endMin: 720 },
        { id: 'a', startMin: 600, endMin: 630 },
        { id: 'b', startMin: 630, endMin: 660 },
      ],
      600,
    );
    expect(laid.find((l) => l.id === 'long')).toMatchObject({ lane: 1, lanes: 2 });
    expect(laid.find((l) => l.id === 'b')).toMatchObject({ lane: 0, lanes: 2 });
  });

  it('weekDays starts on Monday', () => {
    expect(weekDays('2030-01-09')).toEqual([
      '2030-01-07',
      '2030-01-08',
      '2030-01-09',
      '2030-01-10',
      '2030-01-11',
      '2030-01-12',
      '2030-01-13',
    ]);
    expect(weekDays('2030-01-13')[0]).toBe('2030-01-07');
  });

  it('gridBounds spans opening hours on whole hours', () => {
    expect(gridBounds([open('2030-01-07', '10:30', '19:15')], [], TZ)).toEqual({
      startMin: 600,
      endMin: 1200,
    });
  });

  it('gridBounds widens to a walk-in outside hours', () => {
    const late = { startsAt: '2030-01-07T15:30:00Z', endsAt: '2030-01-07T16:00:00Z' }; // 20:30–21:00
    expect(gridBounds([open('2030-01-07')], [late], TZ)).toEqual({ startMin: 600, endMin: 1260 });
  });

  it('gridBounds falls back to 09:00–21:00 when closed', () => {
    expect(gridBounds([closed('2030-01-13')], [], TZ)).toEqual({ startMin: 540, endMin: 1260 });
  });

  it('minutesOnDay clips a range that crosses midnight', () => {
    // 22:00 Mon to 02:00 Tue in Karachi.
    const [start, end] = ['2030-01-07T17:00:00Z', '2030-01-07T21:00:00Z'];
    expect(minutesOnDay(start, end, '2030-01-07', TZ)).toEqual({ startMin: 1320, endMin: 1440 });
    expect(minutesOnDay(start, end, '2030-01-08', TZ)).toEqual({ startMin: 0, endMin: 120 });
    expect(minutesOnDay(start, end, '2030-01-09', TZ)).toBeNull();
  });

  it('labels and shifts ranges', () => {
    expect(rangeLabel('2030-01-07', 'day')).toBe('Mon 7 Jan 2030');
    expect(rangeLabel('2030-01-09', 'week')).toBe('7 – 13 Jan 2030');
    expect(rangeLabel('2030-01-31', 'week')).toBe('28 Jan – 3 Feb 2030');
    expect(rangeLabel('2030-01-01', 'week')).toBe('31 Dec 2029 – 6 Jan 2030');
    expect(shiftDate('2030-01-07', 'week', 1)).toBe('2030-01-14');
    expect(shiftDate('2030-01-07', 'day', -1)).toBe('2030-01-06');
  });

  it('cellAt snaps to the 15-minute cell', () => {
    expect(cellAt(0, 600)).toBe(600);
    expect(cellAt(47, 600)).toBe(615);
    expect(cellAt(48, 600)).toBe(630);
  });
});
