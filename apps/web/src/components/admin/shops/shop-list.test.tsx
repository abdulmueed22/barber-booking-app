import type { AdminShopList } from '@barber/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ShopList } from './shop-list';

const nav = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/shops',
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const counts = { pending: 2, approved: 5, rejected: 1, suspended: 0 };

function list(data: AdminShopList['data']): AdminShopList {
  return { data, meta: { page: 1, limit: 20, total: data.length, counts } };
}

const shop = {
  id: 'shop-1',
  name: 'Fade Studio',
  slug: 'fade-studio',
  city: 'Lahore',
  area: 'Gulberg',
  status: 'pending' as const,
  ownerId: 'o1',
  ownerName: 'Bilal Barber',
  ownerEmail: 'bilal@example.com',
  ownerActive: false,
  submittedAt: '2026-11-20T10:00:00.000Z',
  approvedAt: null,
  avgRating: 0,
  reviewCount: 0,
  createdAt: '2026-11-19T10:00:00.000Z',
};

describe('ShopList', () => {
  it('shows tab counts, rows and the owner-deactivated note', async () => {
    nav.search = '';
    vi.mocked(api.get).mockResolvedValue(list([shop]));
    renderWithClient(<ShopList />);
    expect((await screen.findAllByText('Fade Studio')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Pending\s*2/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getAllByText('Owner deactivated').length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/shops?status=pending&page=1');
  });

  it('empty pending tab says nothing is waiting', async () => {
    nav.search = '';
    vi.mocked(api.get).mockResolvedValue(list([]));
    renderWithClient(<ShopList />);
    expect(await screen.findByText('No shops waiting for approval')).toBeInTheDocument();
  });

  it('switching tab writes the status to the URL', async () => {
    nav.search = '';
    vi.mocked(api.get).mockResolvedValue(list([]));
    renderWithClient(<ShopList />);
    await userEvent.click(screen.getByRole('button', { name: /Suspended/ }));
    expect(nav.replace).toHaveBeenCalledWith('/admin/shops?status=suspended', { scroll: false });
  });
});
