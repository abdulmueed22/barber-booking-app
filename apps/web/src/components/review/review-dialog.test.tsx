import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeMyReview } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { ReviewDialog, type ReviewTarget } from './review-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);

const base = {
  bookingId: 'booking-1',
  shopName: 'Fade Studio',
  visitLabel: '07 Jan 2030 · Haircut',
};
const createTarget: ReviewTarget = { ...base, mode: 'create' };

describe('ReviewDialog', () => {
  it('requires a rating and focuses the first star', async () => {
    renderWithClient(<ReviewDialog target={createTarget} open onOpenChange={() => {}} />);
    expect(await screen.findByRole('dialog', { name: 'Review Fade Studio' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: '1 star, Poor' })).toHaveFocus());
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));
    expect(screen.getByText('Pick 1 to 5 stars')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Your rating' })).toHaveAttribute(
      'aria-describedby',
      'review-rating-error',
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('posts rating and comment', async () => {
    post.mockResolvedValue(makeMyReview({ rating: 5 }));
    const onOpenChange = vi.fn();
    renderWithClient(<ReviewDialog target={createTarget} open onOpenChange={onOpenChange} />);
    await userEvent.click(await screen.findByRole('radio', { name: '5 stars, Excellent' }));
    await userEvent.type(screen.getByLabelText('Comment (optional)'), 'Great fade');
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(post).toHaveBeenCalledWith('/api/v1/bookings/booking-1/review', {
      rating: 5,
      comment: 'Great fade',
    });
    expect(toast.success).toHaveBeenCalledWith('Thanks for your review');
  });

  it('shows REVIEW_EXISTS as an alert', async () => {
    post.mockRejectedValue(
      new ApiError(409, 'REVIEW_EXISTS', 'You have already reviewed this visit'),
    );
    const onOpenChange = vi.fn();
    renderWithClient(<ReviewDialog target={createTarget} open onOpenChange={onOpenChange} />);
    await userEvent.click(await screen.findByRole('radio', { name: '3 stars, Good' }));
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));
    expect(await screen.findByText('You have already reviewed this visit')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('counter shows characters used', async () => {
    renderWithClient(<ReviewDialog target={createTarget} open onOpenChange={() => {}} />);
    expect(await screen.findByText('0 / 1000')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Comment (optional)'), 'Sharp');
    expect(screen.getByText('5 / 1000')).toBeInTheDocument();
  });

  it('edit mode prefills values', async () => {
    patch.mockResolvedValue(makeMyReview({ rating: 2, comment: null }));
    const onOpenChange = vi.fn();
    renderWithClient(
      <ReviewDialog
        target={{ ...base, mode: 'edit', reviewId: 'review-1', rating: 4, comment: 'Good' }}
        open
        onOpenChange={onOpenChange}
      />,
    );
    expect(await screen.findByRole('radio', { name: '4 stars, Very good' })).toBeChecked();
    expect(screen.getByLabelText('Comment (optional)')).toHaveValue('Good');
    await userEvent.click(screen.getByRole('radio', { name: '2 stars, Fair' }));
    await userEvent.clear(screen.getByLabelText('Comment (optional)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patch).toHaveBeenCalledWith('/api/v1/reviews/review-1', { rating: 2, comment: null });
    expect(toast.success).toHaveBeenCalledWith('Review updated');
  });
});
