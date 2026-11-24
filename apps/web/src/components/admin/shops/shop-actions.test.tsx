import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeAdminShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { allowedActions, ShopActions } from './shop-actions';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('ShopActions', () => {
  it('pending shows approve and reject', () => {
    renderWithClient(<ShopActions shop={makeAdminShop()} />);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
  });

  it('reject needs a reason, then posts it', async () => {
    vi.mocked(api.post).mockResolvedValue(makeAdminShop({ status: 'rejected' }));
    renderWithClient(<ShopActions shop={makeAdminShop()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reject shop' }));
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByText('Use at least 10 characters')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Reason'), 'Please add real shop photos');
    await userEvent.click(screen.getByRole('button', { name: 'Reject shop' }));
    expect(api.post).toHaveBeenCalledWith('/api/v1/admin/shops/shop-1/reject', {
      reason: 'Please add real shop photos',
    });
  });

  it('suspend warns about upcoming bookings', async () => {
    renderWithClient(<ShopActions shop={makeAdminShop({ status: 'approved' })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    expect(screen.getByText(/3 upcoming bookings stay active/)).toBeInTheDocument();
  });

  it('suspended shows reactivate only', () => {
    renderWithClient(<ShopActions shop={makeAdminShop({ status: 'suspended' })} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Reactivate']);
  });

  it('rejected shows the reason and no actions', () => {
    renderWithClient(
      <ShopActions shop={makeAdminShop({ status: 'rejected', rejectReason: 'No photos' })} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('No photos')).toBeInTheDocument();
  });

  it('a draft has no actions', () => {
    expect(allowedActions({ status: 'pending', submittedAt: null })).toEqual([]);
  });
});
