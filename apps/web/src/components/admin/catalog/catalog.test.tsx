import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { CatalogList } from './catalog-list';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const lahore = {
  id: 'c1',
  name: 'Lahore',
  slug: 'lahore',
  sortOrder: 1,
  isActive: true,
  shopCount: 4,
};

describe('CatalogList', () => {
  it('adds a city', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [lahore] });
    vi.mocked(api.post).mockResolvedValue({ ...lahore, id: 'c2', name: 'Multan' });
    renderWithClient(<CatalogList kind="cities" />);
    expect(await screen.findByText('Lahore')).toBeInTheDocument();
    expect(screen.getByText('lahore · 4 shops')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Add city' }));
    await userEvent.type(screen.getByLabelText('Name'), '  Multan ');
    await userEvent.click(screen.getByRole('button', { name: 'Add city' }));
    expect(api.post).toHaveBeenCalledWith('/api/v1/admin/cities', { name: 'Multan', sortOrder: 0 });
  });

  it('shows a 409 name clash inline', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [lahore] });
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(409, 'CITY_EXISTS', 'A city with this name already exists'),
    );
    renderWithClient(<CatalogList kind="cities" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add city' }));
    await userEvent.type(screen.getByLabelText('Name'), 'lahore');
    const dialog = screen.getByRole('dialog');
    await userEvent.click(dialog.querySelector('button[type="submit"]')!);
    expect(await screen.findByText('A city with this name already exists')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('renaming a used city warns about its shops', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [lahore] });
    renderWithClient(<CatalogList kind="cities" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Lahore' }));
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Lahore City');
    expect(screen.getByText('This also renames the city on 4 shops.')).toBeInTheDocument();
  });

  it('the switch hides a city from filters', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [lahore] });
    vi.mocked(api.patch).mockResolvedValue({ ...lahore, isActive: false });
    renderWithClient(<CatalogList kind="cities" />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Lahore shown in filters' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/cities/c1', { isActive: false });
  });
});
