import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { GoogleSignIn, googleStartHref } from './google-button';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});
const get = vi.mocked(api.get);

describe('GoogleSignIn (task 11.6)', () => {
  beforeEach(() => get.mockReset());

  it('hidden when provider is off', async () => {
    get.mockResolvedValue({ data: { google: false } });
    const { container } = renderWithClient(<GoogleSignIn next={null} />);
    await vi.waitFor(() => expect(get).toHaveBeenCalledWith('/api/v1/auth/providers'));
    expect(container).toBeEmptyDOMElement();
  });

  it('links with next and role', async () => {
    get.mockResolvedValue({ data: { google: true } });
    renderWithClient(<GoogleSignIn next="/account/bookings" role="barber" />);
    expect(await screen.findByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
      'href',
      '/api/v1/auth/google?next=%2Faccount%2Fbookings&role=barber',
    );
  });

  it('drops an unsafe next', () => {
    expect(googleStartHref('https://evil.example')).toBe('/api/v1/auth/google');
    expect(googleStartHref('//evil.example', 'customer')).toBe('/api/v1/auth/google?role=customer');
  });
});
