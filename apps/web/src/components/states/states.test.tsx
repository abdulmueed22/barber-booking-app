import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { PageSkeleton } from './page-skeleton';
import { RouteError, digestOf } from './route-error';

describe('ErrorState', () => {
  it('renders role=alert with default copy', () => {
    render(<ErrorState />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(alert).toHaveTextContent('Please try again in a moment.');
  });

  it('calls onRetry', async () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} homeHref="/" />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
  });

  it('shows the digest, not the message', () => {
    const error = Object.assign(new Error('relation "users" does not exist'), { digest: 'abc123' });
    render(<RouteError error={error} retry={vi.fn()} homeHref="/" />);
    expect(screen.getByText('abc123')).toBeInTheDocument();
    expect(screen.queryByText(/relation/)).not.toBeInTheDocument();
  });
});

describe('RouteError', () => {
  it('public error boundary calls retry', async () => {
    const retry = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<RouteError error={new Error('x')} retry={retry} homeHref="/" />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('admin boundary links to /admin', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<RouteError error="boom" retry={vi.fn()} homeHref="/admin" homeLabel="Admin home" />);
    expect(screen.getByRole('link', { name: 'Admin home' })).toHaveAttribute('href', '/admin');
  });

  it('digestOf ignores non-Error values', () => {
    expect(digestOf('boom')).toBeUndefined();
    expect(digestOf(Object.assign(new Error('x'), { digest: 'd1' }))).toBe('d1');
  });
});

describe('EmptyState', () => {
  it('renders title, description and action link', () => {
    render(
      <EmptyState
        title="No bookings yet"
        description="Book your first cut."
        action={<Link href="/shops">Find a barber</Link>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No bookings yet' })).toBeInTheDocument();
    expect(screen.getByText('Book your first cut.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find a barber' })).toHaveAttribute('href', '/shops');
  });
});

describe('PageSkeleton', () => {
  it.each(['list', 'detail', 'form', 'dashboard'] as const)(
    'exposes a status with a Loading label (%s)',
    (variant) => {
      render(<PageSkeleton variant={variant} />);
      expect(screen.getByRole('status', { name: 'Loading' })).toHaveAttribute(
        'data-variant',
        variant,
      );
    },
  );
});
