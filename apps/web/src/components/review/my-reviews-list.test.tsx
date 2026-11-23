import type { MyReview, Paginated } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeMyReview } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { MyReviewsList } from './my-reviews-list';

/** The URL does not change until the test says so, like a router.replace that has not landed yet. */
const nav = vi.hoisted(() => ({ search: '' }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/account/reviews',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
const get = vi.mocked(api.get);

const page = (data: MyReview[]): Paginated<MyReview> => ({
  data,
  meta: { page: 1, limit: 10, total: data.length },
});

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = '';
});

describe('MyReviewsList', () => {
  it('?edit= opens the dialog, and closing it does not reopen it before the URL updates', async () => {
    nav.search = 'edit=review-1';
    get.mockResolvedValue(page([makeMyReview()]));
    renderWithClient(<MyReviewsList />);
    expect(await screen.findByRole('dialog', { name: 'Review Fade Studio' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(router.replace).toHaveBeenCalledWith('/account/reviews', { scroll: false });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Review Fade Studio' })).not.toBeInTheDocument(),
    );
    // `nav.search` still holds edit=review-1 here.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('?edit= for a review that can no longer be edited opens nothing', async () => {
    nav.search = 'edit=review-1';
    get.mockResolvedValue(page([makeMyReview({ canEdit: false })]));
    renderWithClient(<MyReviewsList />);
    expect(await screen.findByText('Editing closed')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('empty state links to past bookings', async () => {
    get.mockResolvedValue(page([]));
    renderWithClient(<MyReviewsList />);
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Past bookings' })).toHaveAttribute(
      'href',
      '/account/bookings?tab=past',
    );
  });
});
