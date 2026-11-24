import type { AdminReviewItem } from '@barber/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ReportedReviewCard } from './reported-review-card';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, patch: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const review: AdminReviewItem = {
  id: 'rev-1',
  rating: 1,
  comment: 'Terrible place, avoid',
  barberReply: null,
  isHidden: false,
  reportCount: 3,
  newReportCount: 2,
  moderatedAt: '2026-11-20T00:00:00.000Z',
  createdAt: '2026-11-18T00:00:00.000Z',
  shop: { id: 's1', name: 'Fade Studio', slug: 'fade-studio' },
  author: { id: 'u1', name: 'Hamza' },
  reports: [{ reason: 'offensive', createdAt: '2026-11-21T00:00:00.000Z' }],
};

describe('ReportedReviewCard', () => {
  it('shows the new report count and the reasons', async () => {
    renderWithClient(<ReportedReviewCard review={review} />);
    expect(screen.getByText(/3 reports \(2 new\)/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rated 1 out of 5' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Report reasons' }));
    expect(screen.getByText('Offensive', { exact: false })).toBeInTheDocument();
  });

  it('hide asks for a reason before calling the API', async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...review, isHidden: true });
    renderWithClient(<ReportedReviewCard review={review} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hide review' }));
    expect(api.patch).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Reason'), 'Abusive');
    await userEvent.click(screen.getByRole('button', { name: 'Hide review' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/reviews/rev-1', {
      action: 'hide',
      reason: 'Abusive',
    });
  });

  it('keep needs no confirmation', async () => {
    vi.mocked(api.patch).mockResolvedValue(review);
    renderWithClient(<ReportedReviewCard review={review} />);
    await userEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/reviews/rev-1', { action: 'keep' });
  });

  it('a hidden review offers unhide only', () => {
    renderWithClient(<ReportedReviewCard review={{ ...review, isHidden: true }} />);
    expect(screen.getByRole('button', { name: 'Unhide' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument();
  });
});
