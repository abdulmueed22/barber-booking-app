import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RatingSummary } from './rating-summary';

describe('RatingSummary', () => {
  it('bars have text labels', () => {
    render(
      <RatingSummary
        summary={{
          average: 4.25,
          count: 4,
          distribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2 },
          unreplied: 3,
        }}
      />,
    );
    expect(screen.getByText('4.3')).toBeInTheDocument();
    expect(screen.getByText('from 4 reviews')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '5 stars: 2 reviews' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '3 stars: 1 review' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '1 star: 0 reviews' })).toBeInTheDocument();
    expect(screen.getByText('without a reply')).toBeInTheDocument();
  });

  it('shows a dash when there are no reviews', () => {
    render(
      <RatingSummary
        summary={{
          average: 0,
          count: 0,
          distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          unreplied: 0,
        }}
      />,
    );
    expect(screen.getByText('–')).toBeInTheDocument();
  });
});
