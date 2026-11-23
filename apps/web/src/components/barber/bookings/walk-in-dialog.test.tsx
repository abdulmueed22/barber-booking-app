import type { ServiceItem, StaffMember } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { WalkInDialog } from './walk-in-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const get = vi.mocked(api.get);
const post = vi.mocked(api.post);

const service = (id: string, name: string, staffIds: string[]): ServiceItem => ({
  id,
  name,
  description: null,
  categoryId: null,
  categoryName: null,
  durationMin: 30,
  price: 800,
  isActive: true,
  sortOrder: 0,
  staffIds,
});
const member = (id: string, name: string, serviceIds: string[]): StaffMember => ({
  id,
  name,
  photoUrl: null,
  isActive: true,
  isOwner: id === 'owner',
  serviceIds,
  services: [],
});

const SERVICES = [
  service('cut', 'Haircut', ['owner', 'bilal']),
  service('beard', 'Beard', ['owner']),
];
const STAFF = [
  member('owner', 'Owner Barber', ['cut', 'beard']),
  member('bilal', 'Bilal', ['cut']),
];

beforeEach(() => {
  get.mockImplementation((path: string) =>
    Promise.resolve(path.includes('/services') ? { data: SERVICES } : { data: STAFF }),
  );
});
afterEach(() => vi.useRealTimers());

const renderDialog = (props: Partial<Parameters<typeof WalkInDialog>[0]> = {}) =>
  renderWithClient(
    <WalkInDialog open onOpenChange={() => {}} timezone="Asia/Karachi" {...props} />,
  );

describe('WalkInDialog', () => {
  it('defaults to the next 5-minute mark in the shop zone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-07T09:02:00Z')); // 14:02 in Karachi
    renderDialog();
    expect(await screen.findByLabelText('Start time')).toHaveValue('14:05');
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-07');
  });

  it('prefills staff and time from a calendar cell', async () => {
    renderDialog({ defaults: { staffId: 'bilal', date: '2030-01-08', time: '15:30' } });
    expect(await screen.findByLabelText('Start time')).toHaveValue('15:30');
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-08');
    expect(screen.getByLabelText('Barber')).toHaveValue('bilal');
  });

  it('filters barbers by chosen services', async () => {
    renderDialog();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Beard/ }));
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['First free barber', 'Owner Barber']);
    expect(screen.getByText(/30 min · PKR 800 · ends/)).toBeInTheDocument();
  });

  it('needs a service', async () => {
    renderDialog();
    await userEvent.click(await screen.findByRole('button', { name: 'Add walk-in' }));
    expect(await screen.findByText('Pick at least one service')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('sends the walk-in and closes', async () => {
    post.mockResolvedValue({});
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange, defaults: { date: '2030-01-07', time: '14:05' } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Haircut/ }));
    await user.type(screen.getByLabelText('Customer name (optional)'), 'Ahmed');
    await user.click(screen.getByRole('button', { name: 'Add walk-in' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(post).toHaveBeenCalledWith('/api/v1/barber/bookings/walk-in', {
      serviceIds: ['cut'],
      staffId: null,
      startsAt: '2030-01-07T09:05:00.000Z',
      walkInName: 'Ahmed',
    });
    expect(toast.success).toHaveBeenCalledWith('Walk-in added');
  });

  it('keeps the dialog open on 409 SLOT_TAKEN and SLOT_UNAVAILABLE', async () => {
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Haircut/ }));

    post.mockRejectedValueOnce(new ApiError(409, 'SLOT_TAKEN', 'This time was just taken'));
    await user.click(screen.getByRole('button', { name: 'Add walk-in' }));
    expect(
      await screen.findByText('That barber is busy then. Pick another time or barber.'),
    ).toBeInTheDocument();

    post.mockRejectedValueOnce(
      new ApiError(409, 'SLOT_UNAVAILABLE', 'The walk-in must fit inside opening hours'),
    );
    await user.click(screen.getByRole('button', { name: 'Add walk-in' }));
    expect(
      await screen.findByText('The walk-in must fit inside opening hours'),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
