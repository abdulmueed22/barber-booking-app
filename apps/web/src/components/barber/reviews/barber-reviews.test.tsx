import type { BarberReviewsResponse } from '@barber/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeBarberReview, makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BarberReviews } from './barber-reviews';

const nav = vi.hoisted(() => ({ search: '' }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/barber/reviews',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
vi.mock('@/components/barber/barber-shell', () => ({
  useShop: () => makeShop({ status: 'approved' }),
}));
const get = vi.mocked(api.get);

const summary = {
  average: 4,
  count: 2,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 0 },
  unreplied: 1,
};
const response = (data = [makeBarberReview()]): BarberReviewsResponse => ({
  data,
  meta: { page: 1, limit: 10, total: data.length },
  summary,
});

beforeEach(() => {
  nav.search = '';
  router.replace.mockClear();
  get.mockReset();
});

describe('BarberReviews', () => {
  it('filters write to the URL', async () => {
    get.mockResolvedValue(response());
    renderWithClient(<BarberReviews />);
    expect(await screen.findByText('Sana Malik')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/api/v1/barber/reviews?reply=all&page=1&limit=10');

    await userEvent.click(screen.getByRole('radio', { name: 'Unreplied' }));
    expect(router.replace).toHaveBeenLastCalledWith('/barber/reviews?reply=unreplied', {
      scroll: false,
    });
    await userEvent.selectOptions(screen.getByLabelText('Rating'), '5');
    expect(router.replace).toHaveBeenLastCalledWith('/barber/reviews?rating=5', {
      scroll: false,
    });
  });

  it('reads filters from the URL', async () => {
    nav.search = 'reply=replied&rating=4&page=2';
    get.mockResolvedValue(response());
    renderWithClient(<BarberReviews />);
    await screen.findByText('Sana Malik');
    expect(get).toHaveBeenCalledWith(
      '/api/v1/barber/reviews?reply=replied&page=2&limit=10&rating=4',
    );
  });

  it('filter-empty state clears filters', async () => {
    nav.search = 'rating=3&reply=unreplied';
    get.mockResolvedValue(response([]));
    renderWithClient(<BarberReviews />);
    expect(await screen.findByText('No reviews match these filters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(router.replace).toHaveBeenLastCalledWith('/barber/reviews', { scroll: false });
  });

  it('empty state when the shop has no reviews', async () => {
    get.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0 },
      summary: {
        ...summary,
        average: 0,
        count: 0,
        unreplied: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      },
    });
    renderWithClient(<BarberReviews />);
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
  });

  it('error state with retry', async () => {
    get.mockRejectedValue(new Error('down'));
    renderWithClient(<BarberReviews />);
    expect(await screen.findByText('Reviews could not be loaded.')).toBeInTheDocument();
    get.mockResolvedValue(response());
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Sana Malik')).toBeInTheDocument();
  });
});
