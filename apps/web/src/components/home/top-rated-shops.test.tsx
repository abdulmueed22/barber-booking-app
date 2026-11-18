import type { ShopCard } from '@barber/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }));
// The heart button asks who is logged in; keep it pending (no network in tests).
vi.mock('@/lib/queries/auth', () => ({ useMe: () => ({ isPending: true, data: undefined }) }));
let fetchTopRated: () => Promise<ShopCard[]> = () => Promise.resolve([]);
vi.mock('@/lib/public-api', () => ({ getTopRatedShops: () => fetchTopRated() }));

const { TopRatedShops } = await import('@/components/home/top-rated-shops');

describe('TopRatedShops', () => {
  it('renders six cards', async () => {
    fetchTopRated = () =>
      Promise.resolve(
        Array.from({ length: 6 }, (_, i) =>
          makeCard({ id: `s${i}`, slug: `s${i}`, name: `Shop ${i}` }),
        ),
      );
    renderWithClient(await TopRatedShops());
    expect(screen.getAllByRole('article')).toHaveLength(6);
  });

  it('shows empty state', async () => {
    fetchTopRated = () => Promise.resolve([]);
    renderWithClient(await TopRatedShops());
    expect(screen.getByText('No shops are listed yet. Check back soon.')).toBeInTheDocument();
  });

  it('shows inline error', async () => {
    fetchTopRated = () => Promise.reject(new Error('down'));
    renderWithClient(await TopRatedShops());
    expect(screen.getByText(/couldn.t load shops right now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/');
  });
});
