import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { StarRatingInput } from './star-rating-input';

function Harness({ initial = null }: { initial?: number | null }) {
  const [value, setValue] = useState<number | null>(initial);
  return <StarRatingInput value={value} onChange={setValue} />;
}

describe('StarRatingInput', () => {
  it('each star has a name', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Your rating' })).toBeInTheDocument();
    for (const name of [
      '1 star, Poor',
      '2 stars, Fair',
      '3 stars, Good',
      '4 stars, Very good',
      '5 stars, Excellent',
    ]) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Not rated')).toBeInTheDocument();
  });

  it('shows the chosen word', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('radio', { name: '4 stars, Very good' }));
    expect(screen.getByRole('radio', { name: '4 stars, Very good' })).toBeChecked();
    expect(screen.getByText('Very good')).toBeInTheDocument();
  });

  it('arrow keys change the value', async () => {
    render(<Harness initial={2} />);
    screen.getByRole('radio', { name: '2 stars, Fair' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '3 stars, Good' })).toBeChecked();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: '1 star, Poor' })).toBeChecked();
  });
});
