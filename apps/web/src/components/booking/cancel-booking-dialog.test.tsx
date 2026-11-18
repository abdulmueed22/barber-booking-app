import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeBookingDetail } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { CancelBookingDialog } from './cancel-booking-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const post = vi.mocked(api.post);

describe('CancelBookingDialog', () => {
  it('Keep booking has initial focus', async () => {
    renderWithClient(
      <CancelBookingDialog booking={makeBookingDetail()} open onOpenChange={() => {}} />,
    );
    expect(
      await screen.findByRole('alertdialog', { name: 'Cancel this booking?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep booking' })).toHaveFocus();
    expect(screen.getByText('Fade Studio, 07 Jan 2030, 10:00 AM')).toBeInTheDocument();
  });

  it('sends the reason and closes', async () => {
    post.mockImplementation(() => Promise.resolve(makeBookingDetail({ status: 'cancelled' })));
    const onOpenChange = vi.fn();
    renderWithClient(
      <CancelBookingDialog booking={makeBookingDetail()} open onOpenChange={onOpenChange} />,
    );
    await userEvent.type(screen.getByLabelText('Reason (optional)'), 'Feeling unwell');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(post).toHaveBeenCalledWith('/api/v1/bookings/booking-1/cancel', {
      reason: 'Feeling unwell',
    });
    expect(toast.success).toHaveBeenCalledWith('Booking cancelled');
  });

  it('shows the API message when the window has closed', async () => {
    post.mockImplementation(() =>
      Promise.reject(
        new ApiError(
          409,
          'CHANGE_WINDOW_CLOSED',
          'Bookings can be changed until 2 hours before the start',
        ),
      ),
    );
    const onOpenChange = vi.fn();
    renderWithClient(
      <CancelBookingDialog booking={makeBookingDetail()} open onOpenChange={onOpenChange} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));
    expect(
      await screen.findByText('Bookings can be changed until 2 hours before the start'),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
