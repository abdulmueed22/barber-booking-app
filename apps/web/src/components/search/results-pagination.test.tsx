import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { pageWindow, ResultsPagination } from '@/components/search/results-pagination';
import { suggestionsFor } from '@/components/search/no-results';
import { hrefFor, paramsToSearchQuery, withPage } from '@/lib/shop-search';

const state = paramsToSearchQuery(new URLSearchParams('city=Lahore&openNow=true'));
const href = (page: number) => hrefFor(withPage(state, page));

describe('ResultsPagination', () => {
  it('hidden for one page', () => {
    const { container } = render(<ResultsPagination page={1} totalPages={1} hrefFor={href} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('marks current page', () => {
    render(<ResultsPagination page={2} totalPages={3} hrefFor={href} />);
    expect(screen.getByRole('link', { name: 'Page 2, current page' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Go to previous page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to next page' })).toBeInTheDocument();
  });

  it('shows ellipsis for many pages', () => {
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    render(<ResultsPagination page={5} totalPages={10} hrefFor={href} />);
    expect(screen.getAllByText('More pages')).toHaveLength(2);
  });

  it('links keep the filters', () => {
    render(<ResultsPagination page={1} totalPages={3} hrefFor={href} />);
    expect(screen.getByRole('link', { name: 'Page 3' })).toHaveAttribute(
      'href',
      '/shops?city=Lahore&openNow=true&page=3',
    );
    expect(screen.queryByRole('link', { name: 'Go to previous page' })).not.toBeInTheDocument();
  });
});

describe('no results suggestions', () => {
  it('removes the most limiting filter first and ends with clear all', () => {
    const s = suggestionsFor(
      paramsToSearchQuery(new URLSearchParams('openNow=true&city=Lahore&q=fade')),
    );
    expect(s[0]).toEqual({ label: 'Remove “Open now”', href: '/shops?q=fade&city=Lahore' });
    expect(s.map((x) => x.label)).toContain('Search all of Lahore');
    expect(s.at(-1)).toEqual({ label: 'Clear all filters', href: '/shops' });
  });
});
