import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeBookingDetail } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BookingCard } from './booking-card';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    api: { get: vi.fn(() => new Promise(() => {})), post: vi.fn(), patch: vi.fn() },
  };
});

describe('BookingCard', () => {
  it('shows reschedule and cancel for a changeable booking', () => {
    renderWithClient(<BookingCard booking={makeBookingDetail()} />);
    expect(screen.getByRole('link', { name: 'Fade Studio' })).toHaveAttribute(
      'href',
      '/shops/fade-studio',
    );
    expect(screen.getByText('07 Jan 2030, 10:00 AM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reschedule' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View booking at Fade Studio' })).toHaveAttribute(
      'href',
      '/account/bookings/booking-1',
    );
  });

  it('hides cancel when canCancel is false', () => {
    renderWithClient(
      <BookingCard booking={makeBookingDetail({ canCancel: false, canReschedule: false })} />,
    );
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument();
    expect(screen.getByText('Changes close 2 hours before the start.')).toBeInTheDocument();
  });

  it('status badge has label and icon', () => {
    renderWithClient(
      <BookingCard
        booking={makeBookingDetail({ status: 'no_show', canCancel: false, canReschedule: false })}
      />,
    );
    const badge = screen.getByText('No-show');
    expect(badge).toHaveClass('bg-destructive');
    expect(within(badge).getByText('', { selector: 'svg' })).toHaveAttribute('aria-hidden', 'true');
  });

  it('a started booking that is still confirmed counts as past: Book again, no changes', () => {
    renderWithClient(
      <BookingCard
        booking={makeBookingDetail({
          status: 'confirmed',
          startsAt: '2020-01-07T05:00:00.000Z',
          canCancel: false,
          canReschedule: false,
        })}
      />,
    );
    expect(screen.getByRole('link', { name: 'Book again at Fade Studio' })).toBeInTheDocument();
    expect(screen.queryByText('Changes close 2 hours before the start.')).not.toBeInTheDocument();
  });

  it('past bookings show Book again instead of changes', () => {
    renderWithClient(
      <BookingCard
        booking={makeBookingDetail({ status: 'completed', canCancel: false, canReschedule: false })}
      />,
    );
    expect(screen.getByRole('link', { name: 'Book again at Fade Studio' })).toHaveAttribute(
      'href',
      '/book/fade-studio?services=s1&staff=a&step=3',
    );
    expect(screen.queryByText('Changes close 2 hours before the start.')).not.toBeInTheDocument();
  });
});
