import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeBarberBooking, makeBarberCalendar, makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BookingCalendar, calendarQueryString, parseCalendarParams } from './booking-calendar';

const nav = vi.hoisted(() => ({ search: 'date=2030-01-07' }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/barber/calendar',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
vi.mock('@/components/barber/barber-shell', () => ({
  useShop: () => makeShop({ status: 'approved' }),
}));
const get = vi.mocked(api.get);

const desktopWidth = window.innerWidth;
const BOOKINGS = [
  makeBarberBooking({ id: 'b1', customer: { name: 'Ali Khan', phone: null, email: 'a@x.pk' } }),
  makeBarberBooking({
    id: 'b2',
    status: 'confirmed',
    startsAt: '2030-01-07T06:00:00.000Z',
    endsAt: '2030-01-07T06:45:00.000Z',
    staff: { id: 'bilal', name: 'Bilal' },
    customer: { name: 'Sara Ahmed', phone: null, email: 's@x.pk' },
    actions: ['cancel'],
  }),
  makeBarberBooking({
    id: 'b3',
    status: 'cancelled',
    startsAt: '2030-01-07T08:00:00.000Z',
    endsAt: '2030-01-07T08:30:00.000Z',
    customer: { name: 'Gone Guest', phone: null, email: 'g@x.pk' },
    actions: [],
  }),
];

beforeEach(() => {
  nav.search = 'date=2030-01-07';
  window.innerWidth = 1280;
  get.mockResolvedValue(makeBarberCalendar({ bookings: BOOKINGS }));
});
afterEach(() => {
  window.innerWidth = desktopWidth;
});

describe('calendar URL state', () => {
  it('parses defaults and drops a bad date', () => {
    expect(parseCalendarParams(new URLSearchParams('date=nope'), '2030-01-07')).toEqual({
      view: 'day',
      date: '2030-01-07',
      staff: 'all',
      cancelled: false,
    });
  });

  it('writes only what differs from the defaults', () => {
    const state = { view: 'week' as const, date: '2030-01-07', staff: 'all', cancelled: true };
    expect(calendarQueryString(state, '2030-01-07')).toBe('view=week&cancelled=1');
  });
});

describe('BookingCalendar', () => {
  it('day view renders one column per staff', async () => {
    renderWithClient(<BookingCalendar />);
    expect(await screen.findByRole('button', { name: /Ali Khan/ })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/api/v1/barber/bookings/calendar?date=2030-01-07&view=day');
    const headers = screen.getAllByRole('group');
    expect(headers).toHaveLength(2);
    expect(within(headers[1]!).getByRole('button', { name: /Sara Ahmed/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '10:00 AM to 10:30 AM, Ali Khan, Haircut, Pending' }),
    ).toBeInTheDocument();
  });

  it('hides cancelled until the switch is on', async () => {
    renderWithClient(<BookingCalendar />);
    await screen.findByRole('button', { name: /Ali Khan/ });
    expect(screen.queryByRole('button', { name: /Gone Guest/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Show cancelled' }));
    expect(router.replace).toHaveBeenCalledWith('/barber/calendar?date=2030-01-07&cancelled=1', {
      scroll: false,
    });
  });

  it('shows cancelled bookings when the URL asks for them', async () => {
    nav.search = 'date=2030-01-07&cancelled=1';
    renderWithClient(<BookingCalendar />);
    expect(await screen.findByRole('button', { name: /Gone Guest/ })).toBeInTheDocument();
  });

  it('staff filter shows one column', async () => {
    nav.search = 'date=2030-01-07&staff=bilal';
    renderWithClient(<BookingCalendar />);
    await screen.findByRole('button', { name: /Sara Ahmed/ });
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Ali Khan/ })).not.toBeInTheDocument();
  });

  it('below 768 px renders the agenda list', async () => {
    window.innerWidth = 360;
    renderWithClient(<BookingCalendar />);
    expect(await screen.findByRole('button', { name: /Ali Khan/ })).toHaveTextContent(
      '10:00 AM – 10:30 AM',
    );
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });

  it('next moves one day forward', async () => {
    renderWithClient(<BookingCalendar />);
    await screen.findByRole('button', { name: /Ali Khan/ });
    await userEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(router.replace).toHaveBeenCalledWith('/barber/calendar?date=2030-01-08', {
      scroll: false,
    });
  });

  it('opens the booking sheet with its actions', async () => {
    renderWithClient(<BookingCalendar />);
    await userEvent.click(await screen.findByRole('button', { name: /Ali Khan/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument();
  });

  it('shows an error with Retry when the calendar fails', { timeout: 10_000 }, async () => {
    get.mockRejectedValue(new Error('down'));
    renderWithClient(<BookingCalendar />);
    // Server and network errors are retried twice (1 s, then 2 s) before the error state shows.
    expect(
      await screen.findByText('The calendar could not be loaded.', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
