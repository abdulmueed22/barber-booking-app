import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeBookingDetail } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BookingSuccess } from './booking-success';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn() } };
});
const get = vi.mocked(api.get);

describe('BookingSuccess', () => {
  // No beforeEach mockClear/mockReset: after either, vitest 4 fails the 403 test on its handled
  // rejection. Every test sets its own implementation, so nothing leaks between tests.

  it('shows the booking with calendar, directions and links', async () => {
    get.mockResolvedValue(makeBookingDetail({ note: 'Skin fade' }));
    renderWithClient(<BookingSuccess id="booking-1" />);
    expect(await screen.findByRole('heading', { name: "You're booked" })).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('07 Jan 2030, 10:00 AM')).toBeInTheDocument();
    expect(screen.getByText('Skin fade')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Directions to Fade Studio/ })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=31.52,74.35',
    );
    expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute(
      'href',
      '/account/bookings',
    );
  });

  it('shows Request sent for pending', async () => {
    get.mockResolvedValue(makeBookingDetail({ status: 'pending' }));
    renderWithClient(<BookingSuccess id="booking-1" />);
    expect(await screen.findByRole('heading', { name: 'Request sent' })).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('hides directions without pin and address', async () => {
    const booking = makeBookingDetail();
    get.mockResolvedValue({
      ...booking,
      shop: { ...booking.shop, lat: null, lng: null, address: null, city: null },
    });
    renderWithClient(<BookingSuccess id="booking-1" />);
    await screen.findByRole('heading', { name: "You're booked" });
    expect(screen.queryByRole('link', { name: /Directions/ })).not.toBeInTheDocument();
  });

  it('download creates an .ics blob', async () => {
    get.mockResolvedValue(makeBookingDetail());
    const createObjectURL = vi.fn(() => 'blob:ics');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderWithClient(<BookingSuccess id="booking-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add to calendar' }));
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe('text/calendar;charset=utf-8');
    expect(blob.size).toBeGreaterThan(100); // content itself is covered by ics.test.ts
    expect(click).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:ics');
    click.mockRestore();
  });

  it("another customer's booking shows Booking not found", async () => {
    get.mockImplementation(() =>
      Promise.reject(new ApiError(403, 'FORBIDDEN', 'This booking belongs to another customer')),
    );
    renderWithClient(<BookingSuccess id="booking-x" />);
    expect(await screen.findByRole('heading', { name: 'Booking not found' })).toBeInTheDocument();
  });
});
