import { dateInZone } from '@barber/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeAuthUser, makePublicShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BookingFlow } from './booking-flow';

/** A tiny URL store, so router.push/replace re-render the flow like Next.js does. */
const nav = vi.hoisted(() => {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();
  const set = (href: string) => {
    params = new URLSearchParams(href.split('?')[1] ?? '');
    listeners.forEach((listener) => listener());
  };
  return {
    set,
    get: () => params,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    push: vi.fn((href: string) => set(href)),
    replace: vi.fn((href: string) => set(href)),
  };
});

vi.mock('next/navigation', async () => {
  const React = await import('react');
  return {
    useSearchParams: () => React.useSyncExternalStore(nav.subscribe, nav.get, nav.get),
    useRouter: () => ({ push: nav.push, replace: nav.replace }),
  };
});
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);

const shop = makePublicShop({
  // Open every day so "today" always has a strip day.
  hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isClosed: false,
    opensAt: '10:00',
    closesAt: '20:00',
  })),
  services: [
    {
      id: 's1',
      name: 'Haircut',
      description: null,
      durationMin: 30,
      price: 800,
      categoryId: null,
      categoryName: null,
      staffIds: ['a', 'b'],
    },
    {
      id: 's2',
      name: 'Beard trim',
      description: null,
      durationMin: 15,
      price: 450.5,
      categoryId: null,
      categoryName: null,
      staffIds: ['b'],
    },
  ],
  staff: [
    { id: 'a', name: 'Ali', photoUrl: null, serviceIds: ['s1'] },
    { id: 'b', name: 'Bilal', photoUrl: null, serviceIds: ['s1', 's2'] },
  ],
});

let slotCalls = 0;
function slotsFor(path: string) {
  slotCalls += 1;
  const date = new URLSearchParams(path.split('?')[1]).get('date')!;
  // 05:00Z is 10:00 in Karachi; 13:00Z is 18:00.
  return {
    date,
    timezone: 'Asia/Karachi',
    durationMin: 30,
    slots: [`${date}T05:00:00.000Z`, `${date}T13:00:00.000Z`].map((start) => ({
      start,
      end: start,
      staffIds: ['a', 'b'],
    })),
    reason: null,
    nextAvailableDate: null,
  };
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' });
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

async function toConfirmStep() {
  await userEvent.click(continueButton()); // services → barber
  await heading('Choose a barber');
  await userEvent.click(continueButton()); // barber → date & time
  await heading('Pick a date and time');
  const tenAm = await screen.findByRole('button', { name: /^10:00 AM/ });
  await userEvent.click(tenAm);
  await userEvent.click(continueButton());
  await heading('Review and confirm');
}

describe('BookingFlow', () => {
  beforeEach(() => {
    slotCalls = 0;
    get.mockReset();
    post.mockReset();
    toast.error.mockReset();
    nav.push.mockClear();
    nav.replace.mockClear();
    nav.set('/book/fade-studio');
    get.mockImplementation((path: string) => {
      if (path.includes('/slots?')) return Promise.resolve(slotsFor(path));
      if (path === '/api/v1/shops/fade-studio') return Promise.resolve(shop);
      return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Not found'));
    });
  });

  it('service step needs one service', async () => {
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    expect(continueButton()).toBeDisabled();
    expect(screen.getByText('Pick at least one service to continue.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /Haircut/ }));
    expect(continueButton()).toBeEnabled();
    expect(nav.replace).toHaveBeenLastCalledWith(expect.stringContaining('services=s1'), {
      scroll: false,
    });
  });

  it('booking summary totals prices', async () => {
    nav.set('/book/fade-studio?services=s1,s2');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    const aside = screen.getByRole('complementary');
    expect(within(aside).getByText('PKR 1,250.50')).toBeInTheDocument();
    expect(within(aside).getByText('45 min')).toBeInTheDocument();
  });

  it('staff step lists only staff who offer all services', async () => {
    nav.set('/book/fade-studio?services=s1&step=2');
    const { unmount } = renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose a barber');
    expect(screen.getByRole('radio', { name: /Any available barber/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Ali' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Bilal' })).toBeInTheDocument();
    unmount();
  });

  it('skips the staff step when one staff qualifies', async () => {
    nav.set('/book/fade-studio?services=s1,s2');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await userEvent.click(continueButton());
    await heading('Pick a date and time');
    expect(nav.push).toHaveBeenLastCalledWith(expect.stringContaining('step=3'), { scroll: false });
    expect(screen.getByRole('button', { name: /Bilal/ })).toBeInTheDocument(); // stepper shows the barber
  });

  it('confirm submits once while pending', async () => {
    post.mockReturnValue(new Promise(() => {}));
    nav.set('/book/fade-studio?services=s1');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await toConfirmStep();
    const confirm = screen.getByRole('button', { name: 'Confirm booking' });
    await userEvent.click(confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Booking…' }));
    expect(post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Booking…' })).toBeDisabled();
    const today = dateInZone(new Date(), 'Asia/Karachi');
    expect(post).toHaveBeenCalledWith('/api/v1/bookings', {
      shopId: 'shop1',
      serviceIds: ['s1'],
      staffId: null,
      startsAt: `${today}T05:00:00.000Z`,
    });
  });

  it('409 SLOT_TAKEN returns to step 3 and refetches slots', async () => {
    post.mockRejectedValue(new ApiError(409, 'SLOT_TAKEN', 'This time was just taken'));
    nav.set('/book/fade-studio?services=s1');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await toConfirmStep();
    const callsBefore = slotCalls;
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await heading('Pick a date and time');
    expect(toast.error).toHaveBeenCalledWith('Just taken, pick another slot');
    await waitFor(() => expect(slotCalls).toBeGreaterThan(callsBefore));
    expect(screen.getByRole('button', { name: /^10:00 AM/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(continueButton()).toBeDisabled();
  });

  it('success replaces the URL with the confirmation page', async () => {
    post.mockResolvedValue({ id: 'booking-1' });
    nav.set('/book/fade-studio?services=s1');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await toConfirmStep();
    await userEvent.type(screen.getByLabelText(/Note for the barber/), 'Skin fade');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/book/success/booking-1'));
    expect(post.mock.calls[0]![1]).toMatchObject({ note: 'Skin fade' });
  });

  it('unverified customer sees the verify banner and cannot confirm', async () => {
    get.mockImplementation((path: string) => {
      if (path === '/api/v1/auth/me') {
        return Promise.resolve({ user: makeAuthUser({ emailVerified: false }) });
      }
      if (path.includes('/slots?')) return Promise.resolve(slotsFor(path));
      if (path === '/api/v1/shops/fade-studio') return Promise.resolve(shop);
      return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Not found'));
    });
    nav.set('/book/fade-studio?services=s1');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await toConfirmStep();

    expect(await screen.findByText(/Verify your email to book appointments/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled();
    expect(post).not.toHaveBeenCalled();
  });

  it('403 EMAIL_NOT_VERIFIED shows the verify banner, not a generic error', async () => {
    let verified = true;
    get.mockImplementation((path: string) => {
      if (path === '/api/v1/auth/me') {
        return Promise.resolve({ user: makeAuthUser({ emailVerified: verified }) });
      }
      if (path.includes('/slots?')) return Promise.resolve(slotsFor(path));
      if (path === '/api/v1/shops/fade-studio') return Promise.resolve(shop);
      return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Not found'));
    });
    post.mockImplementation(() => {
      verified = false; // the session was verified-looking but the API says otherwise
      return Promise.reject(
        new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email to book appointments'),
      );
    });
    nav.set('/book/fade-studio?services=s1');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    await toConfirmStep();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(await screen.findByText(/Verify your email to book appointments\./)).toBeInTheDocument();
    expect(
      screen.queryByText('We could not create your booking. Please try again.'),
    ).not.toBeInTheDocument();
  });

  it('shows shop not found for a non-public shop', async () => {
    renderWithClient(<BookingFlow slug="gone" />);
    expect(await screen.findByRole('heading', { name: 'Shop not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find a barber' })).toHaveAttribute('href', '/shops');
  });

  it('notices dropped services from an old link', async () => {
    nav.set('/book/fade-studio?services=s1,removed&step=3');
    renderWithClient(<BookingFlow slug="fade-studio" />);
    await heading('Choose services');
    expect(
      screen.getByText('Some services from your last visit are no longer offered.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Haircut/ })).toBeChecked();
  });
});
