import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HoursTable, formatClosure } from '@/components/shop/hours-table';
import { makePublicShop } from '@/test/fixtures';

const { hours } = makePublicShop();
const DASH = '–';

describe('HoursTable', () => {
  afterEach(() => vi.useRealTimers());

  it('lists monday first and marks closed days', () => {
    // Pin a Wednesday, so neither Monday nor Sunday carries the "Today" label.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T07:00:00Z'));
    render(<HoursTable hours={hours} closures={[]} timezone="Asia/Karachi" />);
    const rows = screen.getAllByRole('row');
    expect(rows[0]).toHaveTextContent(`Monday10:00 am ${DASH} 8:00 pm`);
    expect(rows[6]).toHaveTextContent('SundayClosed');
  });

  it('marks today in the shop time zone', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T19:30:00Z')); // Thursday 00:30 in Karachi
    render(<HoursTable hours={hours} closures={[]} timezone="Asia/Karachi" />);
    expect(screen.getByRole('rowheader', { name: /Thursday/ })).toHaveTextContent('Today');
  });

  it('shows closures in shop time zone', () => {
    const closure = {
      startsAt: '2026-12-25T05:00:00Z',
      endsAt: '2026-12-25T15:00:00Z',
      reason: 'Eid',
    };
    expect(formatClosure(closure, 'Asia/Karachi')).toBe(`25 Dec 2026, 10:00 AM ${DASH} 8:00 PM`);
    render(<HoursTable hours={hours} closures={[closure]} timezone="Asia/Karachi" />);
    expect(screen.getByText(/Closed 25 Dec 2026/)).toHaveTextContent('Eid');
  });

  it('multi-day closures show both dates', () => {
    const closure = {
      startsAt: '2026-12-25T05:00:00Z',
      endsAt: '2026-12-27T15:00:00Z',
      reason: null,
    };
    expect(formatClosure(closure, 'Asia/Karachi')).toBe(
      `25 Dec 2026, 10:00 AM ${DASH} 27 Dec 2026, 8:00 PM`,
    );
  });
});
