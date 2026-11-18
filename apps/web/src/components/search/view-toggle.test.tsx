import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchNavigationProvider } from '@/components/search/search-navigation';
import { ViewToggle } from '@/components/search/view-toggle';
import { paramsToSearchQuery } from '@/lib/shop-search';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

function renderWith(query: string) {
  return render(
    <SearchNavigationProvider state={paramsToSearchQuery(new URLSearchParams(query))}>
      <ViewToggle />
    </SearchNavigationProvider>,
  );
}

describe('ViewToggle', () => {
  beforeEach(() => router.push.mockReset());

  it('map sets view=map', async () => {
    renderWith('city=Lahore&page=2');
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Map' }));
    expect(router.push).toHaveBeenCalledWith('/shops?city=Lahore&view=map', { scroll: false });
  });

  it('list removes view', async () => {
    renderWith('city=Lahore&view=map');
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(router.push).toHaveBeenCalledWith('/shops?city=Lahore', { scroll: false });
  });
});
