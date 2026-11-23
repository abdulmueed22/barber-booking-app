import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeMyReview } from '@/test/fixtures';
import { MyReviewCard } from './my-review-card';

describe('MyReviewCard', () => {
  it('edit button only while editable', async () => {
    const onEdit = vi.fn();
    const review = makeMyReview();
    const { rerender } = render(<MyReviewCard review={review} onEdit={onEdit} />);
    expect(screen.getByText('Editable until 14 Jan 2030')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit your review of Fade Studio' }));
    expect(onEdit).toHaveBeenCalledWith(review);

    rerender(<MyReviewCard review={makeMyReview({ canEdit: false })} onEdit={onEdit} />);
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.getByText('Editing closed')).toBeInTheDocument();
  });

  it('hidden badge and no edit', () => {
    render(
      <MyReviewCard review={makeMyReview({ isHidden: true, canEdit: false })} onEdit={vi.fn()} />,
    );
    expect(screen.getByText('Hidden by a moderator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
  });

  it('shows the reply from the shop', () => {
    render(
      <MyReviewCard review={makeMyReview({ barberReply: 'Thanks, Ayesha!' })} onEdit={vi.fn()} />,
    );
    expect(screen.getByText('Reply from the shop')).toBeInTheDocument();
    expect(screen.getByText('Thanks, Ayesha!')).toBeInTheDocument();
  });
});
