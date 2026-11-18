import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeBookingDetail, makePublicShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { RescheduleDialog } from './reschedule-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), patch: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const get = vi.mocked(api.get);
const patch = vi.mocked(api.patch);

const shop = makePublicShop({
  hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isClosed: false,
    opensAt: '10:00',
    closesAt: '20:00',
  })),
  services: [
    {
      id: 's1',
      name: 'Haircut',
      description: null,
      durationMin: 30,
      price: 800,
      categoryId: null,
      categoryName: null,
      staffIds: ['a', 'b'],
    },
  ],
  staff: [
    { id: 'a', name: 'Ali', photoUrl: null, serviceIds: ['s1'] },
    { id: 'b', name: 'Bilal', photoUrl: null, serviceIds: ['s1'] },
  ],
});

let slotCalls = 0;
function mockApi() {
  slotCalls = 0;
  get.mockImplementation((path: string) => {
    if (path.startsWith('/api/v1/bookings/booking-1/slots')) {
      slotCalls += 1;
      const date = new URLSearchParams(path.split('?')[1]).get('date')!;
      return Promise.resolve({
        date,
        timezone: 'Asia/Karachi',
        durationMin: 30,
        slots: [{ start: `${date}T08:00:00.000Z`, end: `${date}T08:30:00.000Z`, staffIds: ['a'] }],
        reason: null,
        nextAvailableDate: null,
      });
    }
    return Promise.resolve(shop);
  });
}

describe('RescheduleDialog', () => {
  it('shows the current time and the barber choices', async () => {
    mockApi();
    renderWithClient(
      <RescheduleDialog booking={makeBookingDetail()} open onOpenChange={() => {}} />,
    );
    expect(await screen.findByRole('dialog', { name: 'Reschedule booking' })).toBeInTheDocument();
    expect(screen.getByText('Currently: 07 Jan 2030, 10:00 AM')).toBeInTheDocument();
    const select = await screen.findByLabelText('Barber');
    expect(select).toHaveValue('a');
    expect(screen.getByRole('option', { name: 'Ali (current)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Any available barber' })).toBeInTheDocument();
  });

  it('409 keeps the dialog open and refetches', async () => {
    mockApi();
    patch.mockImplementation(() =>
      Promise.reject(new ApiError(409, 'SLOT_TAKEN', 'This time was just taken')),
    );
    const onOpenChange = vi.fn();
    renderWithClient(
      <RescheduleDialog booking={makeBookingDetail()} open onOpenChange={onOpenChange} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: /^1:00 PM/ }));
    const before = slotCalls;
    await userEvent.click(screen.getByRole('button', { name: 'Confirm new time' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Just taken, pick another slot'));
    await waitFor(() => expect(slotCalls).toBeGreaterThan(before));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Reschedule booking' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm new time' })).toBeDisabled();
  });

  it('confirms the new time and closes', async () => {
    mockApi();
    patch.mockImplementation(() =>
      Promise.resolve(
        makeBookingDetail({ startsAt: '2030-01-07T08:00:00.000Z', status: 'pending' }),
      ),
    );
    const onOpenChange = vi.fn();
    renderWithClient(
      <RescheduleDialog booking={makeBookingDetail()} open onOpenChange={onOpenChange} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: /^1:00 PM/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm new time' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patch).toHaveBeenCalledWith('/api/v1/bookings/booking-1', {
      startsAt: '2030-01-07T08:00:00.000Z',
      staffId: 'a',
    });
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('waits for the shop to confirm'),
    );
  });
});
