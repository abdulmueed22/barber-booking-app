import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HeroSearchForm } from '@/components/home/hero-search';

describe('HeroSearchForm', () => {
  it('form submits to /shops with GET', () => {
    render(<HeroSearchForm cities={[]} categories={[]} />);
    const form = screen.getByRole('search', { name: 'Find a barbershop' });
    expect(form).toHaveAttribute('action', '/shops');
    expect(form).toHaveAttribute('method', 'get');
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('type', 'submit');
  });

  it('city and service selects have visible labels', () => {
    render(
      <HeroSearchForm
        cities={[{ city: 'Lahore', shopCount: 3 }]}
        categories={[{ id: 'c1', name: 'Haircut', slug: 'haircut' }]}
      />,
    );
    const city = screen.getByLabelText('City');
    expect(city).toHaveAttribute('name', 'city');
    expect(screen.getByRole('option', { name: 'Lahore (3)' })).toHaveValue('Lahore');
    const service = screen.getByLabelText('Service');
    expect(service).toHaveAttribute('name', 'category');
    expect(screen.getByRole('option', { name: 'Haircut' })).toHaveValue('haircut');
  });

  it('fallback form keeps the same fields', () => {
    render(<HeroSearchForm cities={[]} categories={[]} />);
    expect(screen.getByRole('option', { name: 'All cities' })).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Any service' })).toHaveValue('');
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
  });
});
