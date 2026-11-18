import type { MyShop } from '@barber/shared';

/** A submitted, pending shop with everything filled in. Override what a test needs. */
export function makeShop(overrides: Partial<MyShop> = {}): MyShop {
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
    submittedAt: '2026-11-18T10:00:00.000Z',
    approvedAt: null,
    autoConfirm: false,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    timezone: 'Asia/Karachi',
    avgRating: 0,
    reviewCount: 0,
    hours: [],
    photos: [],
    counts: { activeServices: 1, activeStaff: 1 },
    ...overrides,
  };
}

/** A public search card. */
export function makeCard(overrides: Partial<import('@barber/shared').ShopCard> = {}) {
  return {
    id: 'card1',
    slug: 'fade-studio',
    name: 'Fade Studio',
    city: 'Lahore',
    area: 'Gulberg',
    coverUrl: null,
    logoUrl: null,
    avgRating: 4.6,
    reviewCount: 23,
    minPrice: 800,
    isOpenNow: true,
    distanceKm: null,
    lat: 31.52,
    lng: 74.35,
    categories: ['Haircut'],
    ...overrides,
  } satisfies import('@barber/shared').ShopCard;
}
