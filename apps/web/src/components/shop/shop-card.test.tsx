import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShopCard } from '@/components/shop/shop-card';
import { makeCard } from '@/test/fixtures';

describe('ShopCard', () => {
  it('links to the shop profile', () => {
    render(<ShopCard shop={makeCard()} />);
    expect(screen.getByRole('link', { name: 'Fade Studio' })).toHaveAttribute(
      'href',
      '/shops/fade-studio',
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Fade Studio' })).toBeInTheDocument();
    expect(screen.getByText('Gulberg, Lahore')).toBeInTheDocument();
  });

  it('shows New when there are no reviews', () => {
    render(<ShopCard shop={makeCard({ avgRating: 0, reviewCount: 0 })} />);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'No reviews yet' })).toBeInTheDocument();
  });

  it('hides from price when null', () => {
    const { rerender } = render(<ShopCard shop={makeCard()} />);
    expect(screen.getByText('PKR 800')).toBeInTheDocument();
    rerender(<ShopCard shop={makeCard({ minPrice: null })} />);
    expect(screen.queryByText(/From/)).not.toBeInTheDocument();
  });

  it('open badge has text label', () => {
    const { rerender } = render(<ShopCard shop={makeCard()} />);
    expect(screen.getByText('Open now')).toBeInTheDocument();
    rerender(<ShopCard shop={makeCard({ isOpenNow: false })} />);
    expect(screen.getByText('Closed')).toBeInTheDocument();
  });

  it('cover falls back to icon without image', () => {
    const { rerender } = render(<ShopCard shop={makeCard()} />);
    expect(screen.queryByRole('img', { name: /cover photo/ })).not.toBeInTheDocument();
    rerender(
      <ShopCard
        shop={makeCard({ coverUrl: 'https://res.cloudinary.com/demo/image/upload/a.jpg' })}
      />,
    );
    expect(screen.getByRole('img', { name: 'Fade Studio cover photo' })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640/a.jpg',
    );
  });

  it('rating has accessible label', () => {
    render(<ShopCard shop={makeCard()} />);
    expect(
      screen.getByRole('img', { name: 'Rated 4.6 out of 5 from 23 reviews' }),
    ).toBeInTheDocument();
  });

  it('shows distance when set', () => {
    render(<ShopCard shop={makeCard({ distanceKm: 2.44 })} />);
    expect(screen.getByText('2.4 km away')).toBeInTheDocument();
  });
});
