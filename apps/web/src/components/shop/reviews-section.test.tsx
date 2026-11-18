import type { Paginated, PublicReview } from '@barber/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReviewsList } from '@/components/shop/reviews-section';

const review = (overrides: Partial<PublicReview> = {}): PublicReview => ({
  id: 'r1',
  rating: 5,
  comment: 'Great fade',
  authorName: 'Ali H.',
  createdAt: '2026-11-10T08:00:00.000Z',
  barberReply: null,
  barberRepliedAt: null,
  ...overrides,
});
const page = (data: PublicReview[], total: number, p = 1): Paginated<PublicReview> => ({
  data,
  meta: { page: p, limit: 10, total },
});

describe('ReviewsList', () => {
  it('shows reply block', () => {
    render(
      <ReviewsList
        reviews={page([review({ barberReply: 'Thanks, Ali!' })], 1)}
        timezone="Asia/Karachi"
        slug="fade-studio"
        page={1}
      />,
    );
    expect(screen.getByText('Ali H.')).toBeInTheDocument();
    expect(screen.getByText('10 Nov 2026')).toBeInTheDocument();
    expect(screen.getByText('Reply from the shop')).toBeInTheDocument();
    expect(screen.getByText('Thanks, Ali!')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Rated 5.0 out of 5/ })).toBeInTheDocument();
  });

  it('show more links to next page', () => {
    render(
      <ReviewsList
        reviews={page([review()], 25)}
        timezone="Asia/Karachi"
        slug="fade-studio"
        page={1}
      />,
    );
    expect(screen.getByRole('link', { name: 'Show more reviews' })).toHaveAttribute(
      'href',
      '/shops/fade-studio?reviewsPage=2#reviews',
    );
    expect(screen.queryByRole('link', { name: 'Newer reviews' })).not.toBeInTheDocument();
  });

  it('empty and error states', () => {
    const { rerender } = render(
      <ReviewsList reviews={page([], 0)} timezone="Asia/Karachi" slug="x" page={1} />,
    );
    expect(screen.getByText('No reviews yet.')).toBeInTheDocument();
    rerender(<ReviewsList reviews={null} timezone="Asia/Karachi" slug="x" page={1} />);
    expect(screen.getByText(/couldn.t load reviews/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/shops/x#reviews',
    );
  });
});
