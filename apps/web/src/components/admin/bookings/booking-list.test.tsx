import type { AdminBookingItem, AdminBookingList } from '@barber/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { BookingList } from './booking-list';

const nav = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/bookings',
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const walkIn: AdminBookingItem = {
  id: 'b1',
  startsAt: '2032-06-03T07:00:00.000Z',
  endsAt: '2032-06-03T07:30:00.000Z',
  status: 'confirmed',
  totalPrice: 800,
  isWalkIn: true,
  walkInName: 'Tariq',
  note: null,
  cancelReason: null,
  cancelledBy: null,
  createdAt: '2032-06-01T00:00:00.000Z',
  shop: { id: 's1', name: 'Fade Studio', slug: 'fade-studio', timezone: 'Asia/Karachi' },
  staff: { id: 'st1', name: 'Bilal' },
  customer: null,
  services: [{ name: 'Haircut', price: 800, durationMin: 30 }],
};

const page = (data: AdminBookingItem[]): AdminBookingList => ({
  data,
  meta: { page: 1, limit: 20, total: data.length },
});

describe('BookingList', () => {
  it('renders the walk-in label and sends the URL filters', async () => {
    nav.search = 'status=confirmed&from=2032-06-01&to=2032-06-30';
    vi.mocked(api.get).mockResolvedValue(page([walkIn]));
    renderWithClient(<BookingList />);
    expect((await screen.findAllByText('Walk-in · Tariq')).length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith(
      '/api/v1/admin/bookings?status=confirmed&from=2032-06-01&to=2032-06-30&page=1',
    );
  });

  it('opens the detail sheet', async () => {
    nav.search = '';
    vi.mocked(api.get).mockResolvedValue(page([walkIn]));
    renderWithClient(<BookingList />);
    const [details] = await screen.findAllByRole('button', { name: /Details/ });
    await userEvent.click(details!);
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Fade Studio')).toBeInTheDocument();
    expect(within(sheet).getByText('03 Jun 2032, 12:00 PM')).toBeInTheDocument();
  });

  it('flags an end date before the start date and does not send it', async () => {
    nav.search = 'from=2032-06-10&to=2032-06-01';
    vi.mocked(api.get).mockResolvedValue(page([]));
    renderWithClient(<BookingList />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The end date is before the start date.',
    );
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/bookings?from=2032-06-10&page=1');
  });
});
