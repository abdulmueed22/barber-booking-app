import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveFilters } from '@/components/search/active-filters';
import { SearchNavigationProvider } from '@/components/search/search-navigation';
import { paramsToSearchQuery } from '@/lib/shop-search';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const categories = [{ id: 'c1', name: 'Haircut', slug: 'haircut' }];

function renderWith(query: string) {
  return render(
    <SearchNavigationProvider state={paramsToSearchQuery(new URLSearchParams(query))}>
      <ActiveFilters categories={categories} />
    </SearchNavigationProvider>,
  );
}

describe('ActiveFilters', () => {
  beforeEach(() => router.push.mockReset());

  it('renders a chip per filter', () => {
    renderWith(
      'q=fade&category=haircut&minPrice=500&maxPrice=1500&minRating=4&openNow=true&city=Lahore&lat=31.5&lng=74.3&radiusKm=5',
    );
    for (const label of [
      '“fade”',
      'Haircut',
      'PKR 500–1,500',
      '4+ stars',
      'Open now',
      'Lahore',
      'Within 5 km of you',
    ]) {
      expect(screen.getByRole('button', { name: `Remove filter: ${label}` })).toBeInTheDocument();
    }
  });

  it('removing a chip drops only that key', async () => {
    renderWith('city=Lahore&openNow=true&page=2');
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter: Open now' }));
    expect(router.push).toHaveBeenCalledWith('/shops?city=Lahore', { scroll: false });
  });

  it('chips have remove labels and clear all resets', async () => {
    renderWith('city=Lahore');
    expect(screen.getByRole('button', { name: 'Remove filter: Lahore' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(router.push).toHaveBeenCalledWith('/shops', { scroll: false });
  });

  it('renders nothing without filters', () => {
    const { container } = renderWith('sort=rating');
    expect(container).toBeEmptyDOMElement();
  });
});
