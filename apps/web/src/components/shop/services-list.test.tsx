import type { PublicService } from '@barber/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ServicesList } from '@/components/shop/services-list';

const service = (overrides: Partial<PublicService>): PublicService => ({
  id: 's',
  name: 'Haircut',
  description: null,
  durationMin: 45,
  price: 1200,
  categoryId: 'c1',
  categoryName: 'Haircut',
  staffIds: [],
  ...overrides,
});

describe('ServicesList', () => {
  it('groups by category with other last', () => {
    render(
      <ServicesList
        slug="fade-studio"
        services={[
          service({ id: '1', name: 'Head massage', categoryId: null, categoryName: null }),
          service({ id: '2', name: 'Skin fade' }),
          service({ id: '3', name: 'Beard trim', categoryName: 'Beard' }),
        ]}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Haircut',
      'Beard',
      'Other',
    ]);
  });

  it('shows duration and price and a book link', () => {
    render(<ServicesList slug="fade-studio" services={[service({ id: 'abc' })]} />);
    const row = screen.getByRole('listitem');
    expect(within(row).getByText('45 min')).toBeInTheDocument();
    expect(within(row).getByText('PKR 1,200')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Book Haircut' })).toHaveAttribute(
      'href',
      '/book/fade-studio?services=abc',
    );
  });

  it('long descriptions expand with More', async () => {
    render(
      <ServicesList slug="x" services={[service({ description: 'Long text '.repeat(20) })]} />,
    );
    const more = screen.getByRole('button', { name: 'More' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('empty message', () => {
    render(<ServicesList slug="x" services={[]} />);
    expect(screen.getByText(/hasn.t listed services yet/)).toBeInTheDocument();
  });
});
