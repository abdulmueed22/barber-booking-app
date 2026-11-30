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

/** A public shop profile. */
export function makePublicShop(
  overrides: Partial<import('@barber/shared').PublicShop> = {},
): import('@barber/shared').PublicShop {
  return {
    id: 'shop1',
    slug: 'fade-studio',
    name: 'Fade Studio',
    description: null,
    phone: '03001234567',
    address: '12 Main Boulevard',
    city: 'Lahore',
    area: 'Gulberg',
    lat: 31.52,
    lng: 74.35,
    logoUrl: null,
    coverUrl: null,
    avgRating: 4.5,
    reviewCount: 2,
    timezone: 'Asia/Karachi',
    bookingRules: { minNoticeMin: 60, maxDaysAhead: 30, autoConfirm: false },
    isOpenNow: true,
    hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
      weekday === 0
        ? { weekday, isClosed: true, opensAt: null, closesAt: null }
        : { weekday, isClosed: false, opensAt: '10:00', closesAt: '20:00' },
    ),
    closures: [],
    photos: [],
    services: [],
    staff: [],
    ...overrides,
  };
}

/** A customer booking as `GET /bookings/:id` returns it (Phase 5). */
export function makeBookingDetail(
  overrides: Partial<import('@barber/shared').BookingDetail> = {},
): import('@barber/shared').BookingDetail {
  return {
    id: 'booking-1',
    status: 'confirmed',
    startsAt: '2030-01-07T05:00:00.000Z',
    endsAt: '2030-01-07T05:30:00.000Z',
    totalPrice: 800,
    shop: {
      id: 'shop1',
      slug: 'fade-studio',
      name: 'Fade Studio',
      logoUrl: null,
      city: 'Lahore',
      area: 'Gulberg',
      timezone: 'Asia/Karachi',
      address: '12 Main Boulevard',
      phone: '03001234567',
      lat: 31.52,
      lng: 74.35,
    },
    staff: { id: 'a', name: 'Ali' },
    services: [{ serviceId: 's1', name: 'Haircut', price: 800, durationMin: 30 }],
    canCancel: true,
    canReschedule: true,
    review: null,
    canReview: false,
    note: null,
    cancelReason: null,
    cancelledBy: null,
    cancelledAt: null,
    createdAt: '2030-01-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makeBarberBooking(
  overrides: Partial<import('@barber/shared').BarberBooking> = {},
): import('@barber/shared').BarberBooking {
  return {
    id: 'bb-1',
    status: 'pending',
    startsAt: '2030-01-07T05:00:00.000Z', // 10:00 in Karachi
    endsAt: '2030-01-07T05:30:00.000Z',
    totalPrice: 800,
    staff: { id: 'owner', name: 'Owner Barber' },
    services: [{ serviceId: 's1', name: 'Haircut', price: 800, durationMin: 30 }],
    customer: { name: 'Ali Khan', phone: '03001234567', email: 'ali@example.com' },
    isWalkIn: false,
    walkInName: null,
    note: null,
    cancelReason: null,
    cancelledBy: null,
    cancelledAt: null,
    createdAt: '2030-01-01T10:00:00.000Z',
    actions: ['confirm', 'cancel'],
    ...overrides,
  };
}

export function makeBarberCalendar(
  overrides: Partial<import('@barber/shared').BarberCalendar> = {},
): import('@barber/shared').BarberCalendar {
  return {
    timezone: 'Asia/Karachi',
    view: 'day',
    from: '2030-01-07',
    to: '2030-01-07',
    days: [{ date: '2030-01-07', isClosed: false, opensAt: '10:00', closesAt: '20:00' }],
    staff: [
      { id: 'owner', name: 'Owner Barber', photoUrl: null, isActive: true },
      { id: 'bilal', name: 'Bilal', photoUrl: null, isActive: true },
    ],
    timeOff: [],
    bookings: [],
    ...overrides,
  };
}

/** A review as `GET /reviews/me` returns it (Phase 7). */
export function makeMyReview(
  overrides: Partial<import('@barber/shared').MyReview> = {},
): import('@barber/shared').MyReview {
  return {
    id: 'review-1',
    bookingId: 'booking-1',
    rating: 4,
    comment: 'Clean fade, friendly staff',
    createdAt: '2030-01-07T10:00:00.000Z',
    updatedAt: '2030-01-07T10:00:00.000Z',
    editableUntil: '2030-01-14T10:00:00.000Z',
    canEdit: true,
    isHidden: false,
    barberReply: null,
    barberRepliedAt: null,
    shop: {
      id: 'shop1',
      slug: 'fade-studio',
      name: 'Fade Studio',
      logoUrl: null,
      timezone: 'Asia/Karachi',
    },
    visit: { startsAt: '2030-01-07T05:00:00.000Z', staffName: 'Ali', services: ['Haircut'] },
    ...overrides,
  };
}

/** A review as `GET /barber/reviews` returns it (Phase 7). */
export function makeBarberReview(
  overrides: Partial<import('@barber/shared').BarberReview> = {},
): import('@barber/shared').BarberReview {
  return {
    id: 'br-1',
    rating: 4,
    comment: 'Good cut, short wait',
    customerName: 'Sana Malik',
    createdAt: '2030-01-07T10:00:00.000Z',
    updatedAt: '2030-01-07T10:00:00.000Z',
    isHidden: false,
    barberReply: null,
    barberRepliedAt: null,
    canReply: true,
    canEditReply: false,
    visit: {
      bookingId: 'booking-1',
      startsAt: '2030-01-07T05:00:00.000Z',
      staffName: 'Ali',
      services: ['Fade'],
    },
    ...overrides,
  };
}

export function makeAuthUser(
  overrides: Partial<import('@barber/shared').AuthUser> = {},
): import('@barber/shared').AuthUser {
  return {
    id: 'user-1',
    name: 'Sara Khan',
    email: 'sara@example.com',
    phone: '03001234567',
    role: 'customer',
    avatarUrl: null,
    emailVerified: true,
    hasPassword: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

/** An admin shop detail (Phase 9). */
export function makeAdminShop(
  overrides: Partial<import('@barber/shared').AdminShopDetail> = {},
): import('@barber/shared').AdminShopDetail {
  return {
    id: 'shop-1',
    name: 'Fade Studio',
    slug: 'fade-studio',
    city: 'Lahore',
    area: 'Gulberg',
    status: 'pending',
    ownerId: 'owner-1',
    ownerName: 'Bilal Barber',
    ownerEmail: 'bilal@example.com',
    ownerActive: true,
    submittedAt: '2026-11-20T10:00:00.000Z',
    approvedAt: null,
    avgRating: 0,
    reviewCount: 0,
    createdAt: '2026-11-19T10:00:00.000Z',
    description: null,
    phone: '03001234567',
    address: '12 Main Boulevard',
    lat: 31.5,
    lng: 74.3,
    logoUrl: null,
    coverUrl: null,
    rejectReason: null,
    timezone: 'Asia/Karachi',
    autoConfirm: false,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    owner: {
      id: 'owner-1',
      name: 'Bilal Barber',
      email: 'bilal@example.com',
      phone: null,
      isActive: true,
      emailVerified: true,
      createdAt: '2026-11-01T00:00:00.000Z',
    },
    hours: [],
    services: [],
    staff: [],
    photos: [],
    bookingStats: { upcomingActive: 3, completed: 0, cancelled: 0 },
    history: [],
    ...overrides,
  };
}
