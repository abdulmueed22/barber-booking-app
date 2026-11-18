import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SlotGrid } from './slot-grid';

const DATE = '2030-01-07';
// Asia/Karachi is UTC+5: 05:00Z = 10:00, 08:00Z = 13:00, 13:00Z = 18:00.
const slots = ['05:00', '08:00', '13:00'].map((t) => ({
  start: `${DATE}T${t}:00.000Z`,
  end: `${DATE}T${t.replace(/^\d\d/, (h) => String(Number(h)).padStart(2, '0'))}:30.000Z`,
  staffIds: ['a'],
}));

const base = {
  date: DATE,
  timezone: 'Asia/Karachi',
  reason: null,
  nextAvailableDate: null,
  loading: false,
  error: false,
  selected: null,
  onSelect: vi.fn(),
  onRetry: vi.fn(),
  onPickDate: vi.fn(),
};

describe('SlotGrid', () => {
  it('slot grid groups by part of day and marks the chosen slot', async () => {
    const onSelect = vi.fn();
    render(<SlotGrid {...base} slots={slots} selected={slots[1]!.start} onSelect={onSelect} />);
    const morning = screen.getByRole('group', { name: 'Morning' });
    expect(within(morning).getByRole('button', { name: /^10:00 AM/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const afternoon = screen.getByRole('group', { name: 'Afternoon' });
    expect(within(afternoon).getByRole('button', { name: /^1:00 PM/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('group', { name: 'Evening' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^6:00 PM, Monday 7 January/ }));
    expect(onSelect).toHaveBeenCalledWith(slots[2]);
  });

  it('empty day shows the reason and next available', async () => {
    const onPickDate = vi.fn();
    render(
      <SlotGrid
        {...base}
        slots={[]}
        reason="closed"
        nextAvailableDate="2030-01-08"
        onPickDate={onPickDate}
      />,
    );
    expect(screen.getByText('Closed on Mondays')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next available: Tue 8 Jan' }));
    expect(onPickDate).toHaveBeenCalledWith('2030-01-08');
  });

  it('shows a loading state and an error with retry', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<SlotGrid {...base} slots={undefined} loading />);
    expect(screen.getByRole('status', { name: 'Loading times' })).toBeInTheDocument();
    rerender(<SlotGrid {...base} slots={undefined} error onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
