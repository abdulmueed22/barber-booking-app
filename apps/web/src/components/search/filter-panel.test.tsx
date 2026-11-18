import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FilterPanel, type FilterOptions } from '@/components/search/filter-panel';
import { FilterSheet } from '@/components/search/filter-sheet';
import { SearchNavigationProvider } from '@/components/search/search-navigation';
import { paramsToSearchQuery } from '@/lib/shop-search';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const options: FilterOptions = {
  categories: [
    { id: 'c1', name: 'Haircut', slug: 'haircut' },
    { id: 'c2', name: 'Beard', slug: 'beard' },
  ],
  cities: [{ city: 'Lahore', shopCount: 3 }],
};

function renderWith(query: string, ui: 'panel' | 'sheet' = 'panel') {
  const state = paramsToSearchQuery(new URLSearchParams(query));
  return render(
    <SearchNavigationProvider state={state}>
      {ui === 'panel' ? <FilterPanel options={options} /> : <FilterSheet options={options} />}
    </SearchNavigationProvider>,
  );
}

const pushed = () => router.push.mock.calls.at(-1)?.[0] as string | undefined;

describe('FilterPanel', () => {
  beforeEach(() => router.push.mockReset());

  it('selecting a service pushes category and resets page', async () => {
    renderWith('city=Lahore&page=3');
    await userEvent.click(screen.getByRole('radio', { name: 'Beard' }));
    expect(pushed()).toBe('/shops?city=Lahore&category=beard');
  });

  it('price applies on blur', async () => {
    renderWith('');
    const min = screen.getByLabelText('Min');
    await userEvent.type(min, '500');
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.blur(min);
    expect(pushed()).toBe('/shops?minPrice=500');
  });

  it('price applies on enter', async () => {
    renderWith('');
    await userEvent.type(screen.getByLabelText('Max'), '1500{Enter}');
    expect(pushed()).toBe('/shops?maxPrice=1500');
  });

  it('min above max shows error and does not push', async () => {
    renderWith('');
    await userEvent.type(screen.getByLabelText('Min'), '2000');
    // Leaving Min applies the valid min on its own.
    await userEvent.click(screen.getByLabelText('Max'));
    expect(pushed()).toBe('/shops?minPrice=2000');
    router.push.mockReset();
    await userEvent.type(screen.getByLabelText('Max'), '500');
    fireEvent.blur(screen.getByLabelText('Max'));
    expect(screen.getByRole('alert')).toHaveTextContent('Min must be less than Max');
    expect(screen.getByLabelText('Max')).toHaveAttribute('aria-invalid', 'true');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('open now switch pushes openNow=true', async () => {
    renderWith('');
    await userEvent.click(screen.getByRole('switch', { name: 'Open now' }));
    expect(pushed()).toBe('/shops?openNow=true');
  });

  it('rating and city push their keys', async () => {
    renderWith('');
    await userEvent.click(screen.getByRole('radio', { name: '4+' }));
    expect(pushed()).toBe('/shops?minRating=4');
    await userEvent.selectOptions(screen.getByLabelText('City'), 'Lahore');
    expect(pushed()).toBe('/shops?city=Lahore');
  });
});

describe('FilterSheet', () => {
  beforeEach(() => router.push.mockReset());

  it('shows the active filter count on the button', () => {
    renderWith('city=Lahore&openNow=true&q=fade', 'sheet');
    expect(screen.getByRole('button', { name: /Filters 2 active/ })).toBeInTheDocument();
  });

  it('sheet applies only on show results', async () => {
    renderWith('city=Lahore', 'sheet');
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Haircut' }));
    await userEvent.click(within(dialog).getByRole('switch', { name: 'Open now' }));
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Show results' }));
    expect(pushed()).toBe('/shops?city=Lahore&category=haircut&openNow=true');
  });

  it('sheet close discards changes', async () => {
    renderWith('', 'sheet');
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Beard' }));
    await userEvent.keyboard('{Escape}');
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(
      within(screen.getByRole('dialog')).getByRole('radio', { name: 'All services' }),
    ).toBeChecked();
  });

  it('clear all resets the draft', async () => {
    renderWith('city=Lahore&minRating=4', 'sheet');
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Show results' }));
    expect(pushed()).toBe('/shops');
  });
});
