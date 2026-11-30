import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { meQueryKey } from '@/lib/queries/auth';
import { renderWithClient } from '@/test/render';
import { ReportReviewButton } from './report-review-button';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const get = vi.mocked(api.get);

beforeEach(() => vi.clearAllMocks());

describe('ReportReviewButton', () => {
  it('guest gets a login link with next', async () => {
    get.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Log in'));
    renderWithClient(
      <ReportReviewButton reviewId="r1" authorName="Ali H." shopSlug="fade-studio" />,
    );
    expect(await screen.findByRole('link', { name: 'Report review by Ali H.' })).toHaveAttribute(
      'href',
      '/login?next=%2Fshops%2Ffade-studio%23reviews',
    );
  });

  it('logged-in user opens the dialog', async () => {
    get.mockResolvedValue({
      user: { id: 'u1', name: 'Sana', email: 's@example.com', role: 'customer', avatarUrl: null },
    });
    renderWithClient(
      <ReportReviewButton reviewId="r1" authorName="Ali H." shopSlug="fade-studio" />,
    );
    const button = await screen.findByRole('button', { name: 'Report review by Ali H.' });
    await vi.waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(await screen.findByRole('dialog', { name: 'Report this review' })).toBeInTheDocument();
  });

  it('first render is identical for guest and customer (no hydration mismatch)', () => {
    const html = (me: unknown) => {
      const client = new QueryClient();
      if (me !== undefined) client.setQueryData(meQueryKey, me);
      return renderToString(
        <QueryClientProvider client={client}>
          <ReportReviewButton reviewId="r1" authorName="Ali H." shopSlug="fade-studio" />
        </QueryClientProvider>,
      );
    };
    const server = html(undefined);
    expect(html(null)).toBe(server);
    expect(
      html({ id: 'u1', name: 'Sana', email: 's@example.com', role: 'customer', avatarUrl: null }),
    ).toBe(server);
  });
});
