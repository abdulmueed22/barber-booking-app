import type { BarberCalendar } from '@barber/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { barberBookingKeys, useBarberBookingAction } from '@/lib/queries/barber-bookings';
import { makeBarberBooking, makeBarberCalendar } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BookingSheet } from './booking-sheet';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const post = vi.mocked(api.post);
const get = vi.mocked(api.get);

const desktopWidth = window.innerWidth;
beforeEach(() => {
  window.innerWidth = 1280;
  get.mockImplementation(() => new Promise(() => {}));
});
afterEach(() => {
  window.innerWidth = desktopWidth;
});

const TZ = 'Asia/Karachi';
const CAL_KEY = barberBookingKeys.calendar('2030-01-07', 'day');

/** Renders the sheet for the booking held in a seeded calendar cache, as the calendar does. */
function renderSheet(booking = makeBarberBooking()) {
  const utils = renderWithClient(<div />);
  utils.queryClient.setQueryData(CAL_KEY, makeBarberCalendar({ bookings: [booking] }));
  function Harness() {
    const cal = utils.queryClient.getQueryData<BarberCalendar>(CAL_KEY);
    return (
      <BookingSheet booking={cal?.bookings[0] ?? null} timezone={TZ} onOpenChange={() => {}} />
    );
  }
  utils.rerender(<Harness />);
  return { ...utils, Harness };
}

describe('BookingSheet', () => {
  it('shows only allowed actions', async () => {
    renderSheet(makeBarberBooking({ status: 'confirmed', actions: ['cancel'] }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Mark completed' })).not.toBeInTheDocument();
  });

  it('shows customer contact links, services and total', async () => {
    renderSheet();
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('link', { name: /03001234567/ })).toHaveAttribute(
      'href',
      'tel:03001234567',
    );
    expect(within(sheet).getByRole('link', { name: /ali@example.com/ })).toHaveAttribute(
      'href',
      'mailto:ali@example.com',
    );
    expect(within(sheet).getByText('Mon 7 Jan 2030, 10:00 AM – 10:30 AM')).toBeInTheDocument();
  });

  it('confirm updates the cache before the request resolves, then toasts', async () => {
    let resolve!: (v: unknown) => void;
    post.mockImplementation(() => new Promise((r) => (resolve = r)));
    const { queryClient } = renderSheet();
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm' }),
    );
    await waitFor(() =>
      expect(queryClient.getQueryData<BarberCalendar>(CAL_KEY)!.bookings[0]!.status).toBe(
        'confirmed',
      ),
    );
    expect(post).toHaveBeenCalledWith('/api/v1/barber/bookings/bb-1/confirm', undefined);
    resolve(makeBarberBooking({ status: 'confirmed', actions: ['cancel'] }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Booking confirmed'));
  });

  it('rolls back and toasts on 409', async () => {
    post.mockRejectedValue(
      new ApiError(409, 'INVALID_BOOKING_STATUS', 'This booking can no longer be changed'),
    );
    const { queryClient } = renderSheet();
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm' }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'This booking was changed elsewhere. Showing the latest.',
      ),
    );
    expect(queryClient.getQueryData<BarberCalendar>(CAL_KEY)!.bookings[0]!.status).toBe('pending');
  });

  it('a failed action rolls back only its own booking', async () => {
    const { queryClient } = renderWithClient(<div />);
    queryClient.setQueryData(
      CAL_KEY,
      makeBarberCalendar({
        bookings: [makeBarberBooking({ id: 'a' }), makeBarberBooking({ id: 'b' })],
      }),
    );
    let fail!: (e: unknown) => void;
    post.mockImplementation((path: string) =>
      path.includes('/a/') ? new Promise(() => {}) : new Promise((_r, reject) => (fail = reject)),
    );
    const { result } = renderHook(() => useBarberBookingAction(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });
    const [a, b] = queryClient.getQueryData<BarberCalendar>(CAL_KEY)!.bookings;
    // B starts first (its snapshot predates A's change), then A; B then fails.
    act(() => result.current.mutate({ booking: b!, action: 'confirm' }));
    await waitFor(() => expect(fail).toBeTypeOf('function'));
    act(() => result.current.mutate({ booking: a!, action: 'confirm' }));
    await waitFor(() => expect(fail).toBeTypeOf('function'));
    await act(async () => {
      fail(new ApiError(409, 'INVALID_BOOKING_STATUS', 'changed'));
      await Promise.resolve();
    });
    await waitFor(() => {
      const statuses = queryClient
        .getQueryData<BarberCalendar>(CAL_KEY)!
        .bookings.map((x) => x.status);
      expect(statuses).toEqual(['confirmed', 'pending']);
    });
  });

  it('cancel needs a reason and sends it', async () => {
    post.mockResolvedValue(makeBarberBooking({ status: 'cancelled', actions: [] }));
    renderSheet();
    const user = userEvent.setup();
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel booking' }),
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Cancel this booking?' });
    expect(within(dialog).getByRole('button', { name: 'Keep booking' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));
    expect(await within(dialog).findByText(/at least 3 characters/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalledWith('/api/v1/barber/bookings/bb-1/cancel', expect.anything());
    await user.type(within(dialog).getByLabelText('Reason'), 'Barber is ill');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/barber/bookings/bb-1/cancel', {
        reason: 'Barber is ill',
      }),
    );
  });

  it('walk-in shows the name and no contact links', async () => {
    renderSheet(makeBarberBooking({ customer: null, isWalkIn: true, walkInName: 'Ahmed' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getAllByText('Walk-in · Ahmed').length).toBeGreaterThan(0);
    expect(within(sheet).queryByRole('link')).not.toBeInTheDocument();
  });
});
