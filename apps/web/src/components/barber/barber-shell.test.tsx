import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BarberShell } from './barber-shell';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/barber',
  useRouter: () => router,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const get = vi.mocked(api.get);

const renderShell = () =>
  renderWithClient(
    <BarberShell>
      <p>Page body</p>
    </BarberShell>,
  );

describe('BarberShell', () => {
  beforeEach(() => {
    router.replace.mockReset();
    get.mockReset();
  });

  it('redirects to onboarding on NO_SHOP', async () => {
    get.mockRejectedValue(new ApiError(404, 'NO_SHOP', 'You have not created a shop yet'));
    renderShell();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber/onboarding'));
    expect(screen.queryByText('Page body')).not.toBeInTheDocument();
  });

  it('redirects draft shop to onboarding', async () => {
    get.mockResolvedValue(makeShop({ submittedAt: null }));
    renderShell();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber/onboarding'));
  });

  it('renders the page with the status banner for a submitted shop', async () => {
    get.mockResolvedValue(makeShop());
    renderShell();
    expect(await screen.findByText('Page body')).toBeInTheDocument();
    expect(screen.getByText(/waiting for approval/)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('shows a retry alert when the shop cannot be loaded', async () => {
    get.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong'));
    renderShell();
    expect(await screen.findByText('Your dashboard could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
