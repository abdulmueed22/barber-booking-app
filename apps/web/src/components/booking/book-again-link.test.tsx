import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeBookingDetail } from '@/test/fixtures';
import { BookAgainLink } from './book-again-link';

describe('BookAgainLink', () => {
  it('puts services and staff in the URL and opens the date step', () => {
    const booking = makeBookingDetail({
      services: [
        { serviceId: 's1', name: 'Haircut', price: 800, durationMin: 30 },
        { serviceId: 's2', name: 'Beard', price: 450, durationMin: 15 },
      ],
      staff: { id: 'b', name: 'Bilal' },
    });
    render(<BookAgainLink booking={booking} />);
    expect(screen.getByRole('link', { name: 'Book again at Fade Studio' })).toHaveAttribute(
      'href',
      '/book/fade-studio?services=s1%2Cs2&staff=b&step=3',
    );
  });
});
