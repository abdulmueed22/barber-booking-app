import type { MyShop } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { OnboardingWizard } from './onboarding-wizard';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const search = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search.params,
}));

vi.mock('next/dynamic', () => ({ default: () => () => null }));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    api: { ...actual.api, get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
  };
});

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);

function shop(overrides: Partial<MyShop> = {}): MyShop {
  return {
    id: 'shop1',
    slug: 'royal-cuts',
    name: 'Royal Cuts',
    description: null,
    phone: '03001234567',
    address: '5 Mall Road',
    city: 'Lahore',
    area: null,
    lat: 31.5,
    lng: 74.3,
    logoUrl: null,
    coverUrl: null,
    status: 'pending',
    rejectReason: null,
    submittedAt: null,
    approvedAt: null,
    autoConfirm: false,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    timezone: 'Asia/Karachi',
    avgRating: 0,
    reviewCount: 0,
    hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      isClosed: false,
      opensAt: '10:00',
      closesAt: '20:00',
    })),
    photos: [],
    counts: { activeServices: 1, activeStaff: 1 },
    ...overrides,
  };
}

/** Routes GET calls by path. `myShop` null answers 404 NO_SHOP. */
function serve(myShop: MyShop | null) {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/barber/shop') {
      return myShop
        ? Promise.resolve(myShop)
        : Promise.reject(new ApiError(404, 'NO_SHOP', 'You have not created a shop yet'));
    }
    if (path === '/api/v1/barber/services' || path === '/api/v1/categories') {
      return Promise.resolve({ data: [] });
    }
    return Promise.reject(new Error(`unexpected GET ${path}`));
  });
}

function atStep(step: number | null) {
  search.params = new URLSearchParams(step ? `step=${step}` : '');
}

describe('OnboardingWizard', () => {
  beforeEach(() => {
    router.push.mockReset();
    router.replace.mockReset();
    get.mockReset();
    post.mockReset();
    patch.mockReset();
    window.sessionStorage.clear();
  });

  it('step 1 creates shop and moves to step 2', async () => {
    serve(null);
    atStep(1);
    post.mockResolvedValue(shop({ address: null, city: null, lat: null, lng: null }));
    renderWithClient(<OnboardingWizard />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Shop name'), 'Royal Cuts');
    await user.type(screen.getByLabelText('Shop phone'), '0300 1234567');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/barber/shop', {
        name: 'Royal Cuts',
        description: '',
        phone: '03001234567',
      }),
    );
    expect(router.push).toHaveBeenCalledWith('/barber/onboarding?step=2');
  });

  it('step 2 blocks continue without pin', async () => {
    serve(shop({ address: null, city: null, lat: null, lng: null }));
    atStep(2);
    renderWithClient(<OnboardingWizard />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Street address'), '5 Mall Road');
    await user.type(screen.getByLabelText('City'), 'Lahore');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText("Set your shop's location on the map")).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it('step 4 continue disabled without active service', async () => {
    window.sessionStorage.setItem('onboarding:hours-saved:shop1', '1');
    serve(shop({ counts: { activeServices: 0, activeStaff: 1 } }));
    atStep(4);
    renderWithClient(<OnboardingWizard />);

    expect(await screen.findByText('No services yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(screen.getByText('Add at least one visible service to continue.')).toBeVisible();
  });

  it('submit shows missing items as links', async () => {
    serve(shop());
    atStep(6);
    post.mockRejectedValue(
      new ApiError(409, 'SHOP_INCOMPLETE', 'Some shop details are missing', {
        missing: ['location', 'services'],
      }),
    );
    renderWithClient(<OnboardingWizard />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Submit for approval' }));

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Add a visible service that a barber offers' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set the location on the map' }));
    expect(router.push).toHaveBeenCalledWith('/barber/onboarding?step=2');
  });

  it('submit success redirects to /barber', async () => {
    serve(shop());
    atStep(6);
    post.mockResolvedValue(shop({ submittedAt: '2026-11-18T10:00:00.000Z' }));
    renderWithClient(<OnboardingWizard />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Submit for approval' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber'));
    expect(post).toHaveBeenCalledWith('/api/v1/barber/shop/submit');
  });

  it('step beyond progress redirects back', async () => {
    serve(shop({ address: null, city: null, lat: null, lng: null }));
    atStep(5);
    renderWithClient(<OnboardingWizard />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber/onboarding?step=2'));
  });

  it('submitted shop goes to the dashboard', async () => {
    serve(shop({ submittedAt: '2026-11-18T10:00:00.000Z' }));
    atStep(null);
    renderWithClient(<OnboardingWizard />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber'));
  });
});
