import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { ShopStatusBanner } from './shop-status-banner';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const post = vi.mocked(api.post);

describe('ShopStatusBanner', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('pending shows waiting message', () => {
    renderWithClient(<ShopStatusBanner shop={makeShop()} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      "Your shop is waiting for approval. Customers can't see it yet.",
    );
  });

  it('rejected shows reason and resubmit', async () => {
    post.mockRejectedValue(
      new ApiError(409, 'SHOP_INCOMPLETE', 'Some shop details are missing', {
        missing: ['hours'],
      }),
    );
    renderWithClient(
      <ShopStatusBanner shop={makeShop({ status: 'rejected', rejectReason: 'Blurry photos' })} />,
    );
    expect(screen.getByText('Blurry photos')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Resubmit for approval' }));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/barber/shop/submit'));
    expect(await screen.findByRole('link', { name: 'Open on at least one day' })).toHaveAttribute(
      'href',
      '/barber/hours',
    );
  });

  it('suspended has no action', () => {
    renderWithClient(<ShopStatusBanner shop={makeShop({ status: 'suspended' })} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your shop is suspended. Contact support.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('approved renders nothing', () => {
    const { container } = renderWithClient(
      <ShopStatusBanner shop={makeShop({ status: 'approved' })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
