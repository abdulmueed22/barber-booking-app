import {
  addDaysIso,
  BARBER_BOOKINGS_PAGE_LIMIT,
  BOOKING_STATUSES,
  type BarberBookingSort,
  type BookingStatus,
} from '@barber/shared';

/** URL state of `/barber/bookings` (spec 6.3), and its translation into the API query. */

export const PRESETS = ['upcoming', 'today', 'past', 'all', 'custom'] as const;
export type Preset = (typeof PRESETS)[number];

export const PRESET_LABELS: Record<Preset, string> = {
  upcoming: 'Upcoming',
  today: 'Today',
  past: 'Past',
  all: 'All',
  custom: 'Custom',
};

export type BookingFilters = {
  preset: Preset;
  /** Only used by the custom preset. */
  from: string;
  to: string;
  status: BookingStatus[];
  staff: string;
  q: string;
  page: number;
};

/** Search starts at 2 characters (same rule as the API). */
export const MIN_SEARCH = 2;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (v: string | null) =>
  v && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : '';

export const DEFAULT_FILTERS: Omit<BookingFilters, 'page'> = {
  preset: 'upcoming',
  from: '',
  to: '',
  status: [],
  staff: '',
  q: '',
};

export function parseFilters(params: URLSearchParams): BookingFilters {
  const preset = (PRESETS as readonly string[]).includes(params.get('preset') ?? '')
    ? (params.get('preset') as Preset)
    : 'upcoming';
  const status = [
    ...new Set(
      (params.get('status') ?? '')
        .split(',')
        .filter((s): s is BookingStatus => (BOOKING_STATUSES as readonly string[]).includes(s)),
    ),
  ];
  const page = Number.parseInt(params.get('page') ?? '1', 10);
  return {
    preset,
    from: preset === 'custom' ? validDate(params.get('from')) : '',
    to: preset === 'custom' ? validDate(params.get('to')) : '',
    status,
    staff: params.get('staff') ?? '',
    q: (params.get('q') ?? '').trim().slice(0, 100),
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

/** Date range and sort of a preset, in shop-local dates. */
export function presetRange(
  f: Pick<BookingFilters, 'preset' | 'from' | 'to'>,
  today: string,
): { from?: string; to?: string; sort: BarberBookingSort } {
  switch (f.preset) {
    case 'upcoming':
      return { from: today, sort: 'starts_at' };
    case 'today':
      return { from: today, to: today, sort: 'starts_at' };
    case 'past':
      return { to: addDaysIso(today, -1), sort: '-starts_at' };
    case 'all':
      return { sort: '-starts_at' };
    case 'custom': {
      const [from, to] = f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from, f.to];
      return { ...(from ? { from } : {}), ...(to ? { to } : {}), sort: 'starts_at' };
    }
  }
}

/** Query string for `GET /api/v1/barber/bookings`. */
export function filtersToQuery(f: BookingFilters, today: string): string {
  const range = presetRange(f, today);
  const params = new URLSearchParams();
  if (range.from) params.set('from', range.from);
  if (range.to) params.set('to', range.to);
  if (f.status.length > 0) params.set('status', f.status.join(','));
  if (f.staff) params.set('staffId', f.staff);
  if (f.q.length >= MIN_SEARCH) params.set('q', f.q);
  params.set('sort', range.sort);
  params.set('page', String(f.page));
  params.set('limit', String(BARBER_BOOKINGS_PAGE_LIMIT));
  return params.toString();
}

/** Query string for the page URL; defaults are left out so the plain URL is the default view. */
export function filtersToUrl(f: BookingFilters): string {
  const params = new URLSearchParams();
  if (f.preset !== 'upcoming') params.set('preset', f.preset);
  if (f.preset === 'custom' && f.from) params.set('from', f.from);
  if (f.preset === 'custom' && f.to) params.set('to', f.to);
  if (f.status.length > 0) params.set('status', f.status.join(','));
  if (f.staff) params.set('staff', f.staff);
  if (f.q) params.set('q', f.q);
  if (f.page > 1) params.set('page', String(f.page));
  return params.toString();
}

/** Any filter change goes back to page 1. */
export function withFilter(
  f: BookingFilters,
  patch: Partial<Omit<BookingFilters, 'page'>>,
): BookingFilters {
  return { ...f, ...patch, page: 1 };
}

export function isDefaultFilters(f: BookingFilters): boolean {
  return (
    f.preset === DEFAULT_FILTERS.preset &&
    f.status.length === 0 &&
    !f.staff &&
    !f.q &&
    !f.from &&
    !f.to
  );
}
