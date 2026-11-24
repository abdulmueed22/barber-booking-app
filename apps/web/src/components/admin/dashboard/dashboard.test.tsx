import type { AdminStats } from '@barber/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { AdminDashboard } from './admin-dashboard';
import { trendSummary } from './bookings-chart';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

function makeStats(overrides: Partial<AdminStats> = {}): AdminStats {
  return {
    users: {
      total: 1234,
      customers: 1100,
      barbers: 120,
      admins: 14,
      inactive: 3,
      newThisMonth: 42,
    },
    shops: { pending: 4, approved: 87, rejected: 2, suspended: 1, drafts: 5 },
    bookings: { today: 17, thisMonth: 389, upcoming: 120 },
    series: {
      bucket: 'day',
      points: [
        { date: '2026-11-22', bookings: 10, cancelled: 1 },
        { date: '2026-11-23', bookings: 0, cancelled: 0 },
        { date: '2026-11-24', bookings: 15, cancelled: 2 },
        { date: '2026-11-25', bookings: 20, cancelled: 0 },
      ],
    },
    topShops: [
      {
        id: 's1',
        name: 'Fade Studio',
        slug: 'fade-studio',
        city: 'Lahore',
        avgRating: 4.9,
        reviewCount: 88,
        bookingsThisMonth: 31,
      },
    ],
    generatedAt: '2026-11-24T10:00:00.000Z',
    ...overrides,
  };
}

describe('AdminDashboard', () => {
  it('renders stat numbers and top shops', async () => {
    vi.mocked(api.get).mockResolvedValue(makeStats());
    renderWithClient(<AdminDashboard />);
    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('87')).toBeInTheDocument();
    expect(screen.getByText('17')).toBeInTheDocument();
    expect(screen.getByText('389')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '4 pending' })).toHaveAttribute('href', '/admin/shops');
    expect(screen.getByRole('link', { name: 'Fade Studio' })).toHaveAttribute(
      'href',
      '/admin/shops/s1',
    );
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/stats?range=30d');
  });

  it('toggles to the table view', async () => {
    vi.mocked(api.get).mockResolvedValue(makeStats());
    renderWithClient(<AdminDashboard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show as table' }));
    expect(screen.getByRole('columnheader', { name: 'Cancelled' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Tue 24 Nov 2026' })).toBeInTheDocument();
  });

  it('shows the empty top shops message', async () => {
    vi.mocked(api.get).mockResolvedValue(makeStats({ topShops: [] }));
    renderWithClient(<AdminDashboard />);
    expect(await screen.findByText('No rated shops yet')).toBeInTheDocument();
  });

  it('switching range refetches', async () => {
    vi.mocked(api.get).mockResolvedValue(makeStats());
    renderWithClient(<AdminDashboard />);
    await userEvent.click(await screen.findByRole('radio', { name: '12 months' }));
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/stats?range=12m');
  });

  it('summarises the trend', () => {
    expect(trendSummary(makeStats().series, '30d')).toBe(
      '45 bookings in the last 30 days, 3 cancelled. Up 250% in the second half of the period.',
    );
  });
});
