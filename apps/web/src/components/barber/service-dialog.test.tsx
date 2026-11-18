import type { ServiceItem } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { DeleteServiceDialog, ServiceDialog } from './service-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    api: { ...actual.api, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  };
});

const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);
const del = vi.mocked(api.delete);

const service: ServiceItem = {
  id: 's1',
  name: 'Skin fade',
  description: null,
  categoryId: null,
  categoryName: null,
  durationMin: 45,
  price: 1200,
  isActive: true,
  sortOrder: 0,
  staffIds: [],
};

describe('ServiceDialog', () => {
  beforeEach(() => {
    post.mockReset();
    patch.mockReset();
    del.mockReset();
  });

  it('submits duration and price', async () => {
    post.mockResolvedValue({ ...service, name: 'Beard trim' });
    const onOpenChange = vi.fn();
    renderWithClient(<ServiceDialog open onOpenChange={onOpenChange} categories={[]} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Name'), 'Beard trim');
    await user.type(screen.getByLabelText('Price'), '650.50');
    await user.click(screen.getByRole('button', { name: 'Add service' }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/barber/services', {
        name: 'Beard trim',
        description: undefined,
        categoryId: null,
        durationMin: 30,
        price: 650.5,
        isActive: true,
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('rejects a price with three decimals', async () => {
    renderWithClient(<ServiceDialog open onOpenChange={vi.fn()} categories={[]} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Name'), 'Beard trim');
    await user.type(screen.getByLabelText('Price'), '10.125');
    await user.click(screen.getByRole('button', { name: 'Add service' }));

    expect(await screen.findByText('Enter a price in rupees, e.g. 1200 or 1200.50')).toBeVisible();
    expect(post).not.toHaveBeenCalled();
  });

  it('shows hide instead on SERVICE_IN_USE', async () => {
    del.mockRejectedValue(
      new ApiError(409, 'SERVICE_IN_USE', 'This service has bookings. Hide it instead.'),
    );
    patch.mockResolvedValue({ ...service, isActive: false });
    const onOpenChange = vi.fn();
    renderWithClient(<DeleteServiceDialog service={service} onOpenChange={onOpenChange} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('This service has bookings')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide instead' }));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/api/v1/barber/services/s1', { isActive: false }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
