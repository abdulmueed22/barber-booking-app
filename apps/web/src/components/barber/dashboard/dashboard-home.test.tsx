import type { BarberDashboard, ShopStatus } from '@barber/shared';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeBarberBooking, makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { DashboardHome } from './dashboard-home';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const shop = vi.hoisted((): { status: ShopStatus } => ({ status: 'approved' }));
vi.mock('@/components/barber/barber-shell', () => ({
  useShop: () => makeShop({ status: shop.status, name: 'Fade Studio' }),
  BarberPageHeader: ({ title, description }: { title: string; description?: string }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  ),
}));
const get = vi.mocked(api.get);

const make = (overrides: Partial<BarberDashboard> = {}): BarberDashboard => ({
  timezone: 'Asia/Karachi',
  today: '2030-01-07',
  shopStatus: 'approved',
  todayBookings: [
    makeBarberBooking({ id: 't1' }),
    makeBarberBooking({ id: 't2', customer: null, isWalkIn: true, walkInName: 'Ahmed' }),
  ],
  nextCustomer: makeBarberBooking({ id: 't1' }),
  counts: { today: 2, pendingRequests: 3, thisWeek: 9 },
  rating: { average: 4.62, count: 23 },
  ...overrides,
});

beforeEach(() => {
  shop.status = 'approved';
  get.mockResolvedValue(make());
});

describe('DashboardHome', () => {
  it('shows the four stats', async () => {
    renderWithClient(<DashboardHome />);
    const today = await screen.findByRole('link', { name: /Today's bookings/ });
    expect(today).toHaveTextContent('2');
    expect(screen.getByText('This week').parentElement).toHaveTextContent('9');
    expect(screen.getByText('4.6')).toBeInTheDocument();
    expect(screen.getByText('23 reviews')).toBeInTheDocument();
    expect(screen.getByText('Monday 7 January')).toBeInTheDocument();
  });

  it('pending card links to filtered bookings', async () => {
    renderWithClient(<DashboardHome />);
    expect(await screen.findByRole('link', { name: /Pending requests/ })).toHaveAttribute(
      'href',
      '/barber/bookings?preset=upcoming&status=pending',
    );
  });

  it('no reviews yet text', async () => {
    get.mockResolvedValue(make({ rating: { average: 0, count: 0 } }));
    renderWithClient(<DashboardHome />);
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
  });

  it('shows the next customer with actions and today’s schedule', async () => {
    renderWithClient(<DashboardHome />);
    expect(await screen.findByRole('heading', { name: 'Next customer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(screen.getByText('Walk-in · Ahmed')).toBeInTheDocument();
  });

  it('next customer and schedule empty states', async () => {
    get.mockResolvedValue(
      make({
        todayBookings: [],
        nextCustomer: null,
        counts: { today: 0, pendingRequests: 0, thisWeek: 0 },
      }),
    );
    renderWithClient(<DashboardHome />);
    expect(await screen.findByText('No upcoming bookings.')).toBeInTheDocument();
    expect(screen.getByText('No bookings today.')).toBeInTheDocument();
  });

  it('a shop that is not approved explains why it is empty', async () => {
    shop.status = 'pending';
    get.mockResolvedValue(make({ shopStatus: 'pending', todayBookings: [], nextCustomer: null }));
    renderWithClient(<DashboardHome />);
    expect(
      await screen.findAllByText('Bookings appear here once your shop is approved.'),
    ).toHaveLength(2);
  });
});
