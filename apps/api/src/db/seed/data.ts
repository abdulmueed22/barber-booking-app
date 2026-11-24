import type { ShopStatus } from '@barber/shared';

/** Static demo data. Emails and the shop list are part of the demo contract (README, tests). */

export type SeedUser = { name: string; email: string; phone: string; isActive?: boolean };

export const ADMIN: SeedUser = {
  name: 'Platform Admin',
  email: 'admin@demo.com',
  phone: '+923000000001',
};

/** Index i owns SHOPS[i]. */
export const BARBERS: SeedUser[] = [
  { name: 'Usman Tariq', email: 'barber@demo.com', phone: '+923001110001' },
  { name: 'Bilal Ahmed', email: 'barber2@demo.com', phone: '+923001110002' },
  { name: 'Hamza Sheikh', email: 'barber3@demo.com', phone: '+923001110003' },
  { name: 'Faisal Qureshi', email: 'barber4@demo.com', phone: '+923001110004' },
  { name: 'Imran Siddiqui', email: 'barber5@demo.com', phone: '+923001110005' },
  { name: 'Kashif Raza', email: 'barber6@demo.com', phone: '+923001110006' },
  { name: 'Adnan Malik', email: 'barber7@demo.com', phone: '+923001110007' },
];

/** Index 0 is the main demo customer. The last one is deactivated (admin demo, task 9.3). */
export const CUSTOMERS: SeedUser[] = [
  { name: 'Ali Hassan', email: 'customer@demo.com', phone: '+923211230001' },
  { name: 'Ayesha Khan', email: 'customer2@demo.com', phone: '+923211230002' },
  { name: 'Zain Abbas', email: 'customer3@demo.com', phone: '+923211230003' },
  { name: 'Sara Iqbal', email: 'customer4@demo.com', phone: '+923211230004' },
  { name: 'Omar Farooq', email: 'customer5@demo.com', phone: '+923211230005' },
  { name: 'Hira Javed', email: 'customer6@demo.com', phone: '+923211230006' },
  { name: 'Ahmed Nawaz', email: 'customer7@demo.com', phone: '+923211230007' },
  { name: 'Fatima Zahra', email: 'customer8@demo.com', phone: '+923211230008' },
  { name: 'Hassan Raza', email: 'customer9@demo.com', phone: '+923211230009' },
  { name: 'Danish Mirza', email: 'customer10@demo.com', phone: '+923211230010', isActive: false },
];

export const CATEGORIES = [
  { name: 'Haircut', slug: 'haircut' },
  { name: 'Beard', slug: 'beard' },
  { name: 'Facial', slug: 'facial' },
  { name: 'Colour', slug: 'colour' },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]['slug'];

/** Cities in the search filter list (task 9.7): the seed shop cities plus other large cities. */
export const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad'] as const;

type BaseService = {
  key: string;
  name: string;
  category: CategorySlug;
  durationMin: number;
  price: number;
  description: string;
};

/** The service menu shops pick from. Prices are PKR before each shop's multiplier. */
export const SERVICE_MENU: BaseService[] = [
  {
    key: 'haircut',
    name: 'Haircut',
    category: 'haircut',
    durationMin: 30,
    price: 800,
    description: 'Classic cut with wash and style.',
  },
  {
    key: 'skin-fade',
    name: 'Skin fade',
    category: 'haircut',
    durationMin: 45,
    price: 1200,
    description: 'Clean skin fade finished with a razor line-up.',
  },
  {
    key: 'kids-cut',
    name: 'Kids haircut',
    category: 'haircut',
    durationMin: 20,
    price: 500,
    description: 'Haircut for children under 12.',
  },
  {
    key: 'beard-trim',
    name: 'Beard trim',
    category: 'beard',
    durationMin: 15,
    price: 400,
    description: 'Shape and trim with a hot towel finish.',
  },
  {
    key: 'hot-shave',
    name: 'Hot towel shave',
    category: 'beard',
    durationMin: 30,
    price: 700,
    description: 'Traditional straight-razor shave.',
  },
  {
    key: 'facial',
    name: 'Classic facial',
    category: 'facial',
    durationMin: 45,
    price: 1500,
    description: 'Cleanse, scrub, steam and mask.',
  },
  {
    key: 'charcoal-facial',
    name: 'Charcoal facial',
    category: 'facial',
    durationMin: 60,
    price: 2200,
    description: 'Deep-cleansing charcoal facial.',
  },
  {
    key: 'hair-colour',
    name: 'Hair colour',
    category: 'colour',
    durationMin: 90,
    price: 3000,
    description: 'Full hair colour with premium dye.',
  },
  {
    key: 'beard-colour',
    name: 'Beard colour',
    category: 'colour',
    durationMin: 30,
    price: 900,
    description: 'Natural-looking beard colour.',
  },
];

/** `HH:mm` open/close per weekday (0 = Sunday), or null when closed. */
export type WeeklyHours = Record<number, { open: string; close: string } | null>;

const MON_SAT = { open: '10:00', close: '21:00' };

function weeklyHours(sunday: { open: string; close: string } | null): WeeklyHours {
  return { 0: sunday, 1: MON_SAT, 2: MON_SAT, 3: MON_SAT, 4: MON_SAT, 5: MON_SAT, 6: MON_SAT };
}

export type SeedStaff = {
  key: string;
  name: string;
  /** Service keys, or 'all' for every service of the shop. */
  services: string[] | 'all';
  isActive?: boolean;
};

export type SeedShop = {
  key: string;
  name: string;
  slug: string;
  description: string;
  phone: string;
  address: string;
  city: 'Lahore' | 'Karachi';
  area: string;
  lat: number;
  lng: number;
  status: ShopStatus;
  autoConfirm: boolean;
  hours: WeeklyHours;
  serviceKeys: string[];
  /** Price multiplier for this shop (rounded to Rs 50, clamped to 300–3,500). */
  priceFactor: number;
  /** The first staff row is the owner. */
  staff: SeedStaff[];
};

/** Index i is owned by BARBERS[i]. The first six are approved; the last one is pending. */
export const SHOPS: SeedShop[] = [
  {
    key: 'fade-studio',
    name: 'Fade Studio',
    slug: 'fade-studio',
    description:
      'Modern barbershop in the heart of Gulberg known for sharp fades and relaxed vibes. Open on Sundays.',
    phone: '+924235710001',
    address: '24-C Main Boulevard, Gulberg III',
    city: 'Lahore',
    area: 'Gulberg',
    lat: 31.5204,
    lng: 74.3487,
    status: 'approved',
    autoConfirm: true,
    hours: weeklyHours({ open: '12:00', close: '20:00' }),
    serviceKeys: [
      'haircut',
      'skin-fade',
      'kids-cut',
      'beard-trim',
      'hot-shave',
      'facial',
      'beard-colour',
    ],
    priceFactor: 1.1,
    staff: [
      { key: 'owner', name: 'Usman Tariq', services: 'all' },
      {
        key: 'second',
        name: 'Rizwan Ali',
        services: ['haircut', 'skin-fade', 'kids-cut', 'beard-trim'],
      },
      {
        key: 'third',
        name: 'Naveed Akhtar',
        services: ['beard-trim', 'hot-shave', 'facial', 'beard-colour'],
      },
    ],
  },
  {
    key: 'gentlemens-cut',
    name: "The Gentlemen's Cut",
    slug: 'the-gentlemens-cut',
    description: 'Premium grooming lounge in DHA with classic cuts, hot towel shaves and facials.',
    phone: '+924235710002',
    address: '112 Commercial Area, DHA Phase 5',
    city: 'Lahore',
    area: 'DHA Phase 5',
    lat: 31.4697,
    lng: 74.4091,
    status: 'approved',
    autoConfirm: false,
    hours: weeklyHours(null),
    serviceKeys: ['haircut', 'skin-fade', 'hot-shave', 'facial', 'charcoal-facial', 'hair-colour'],
    priceFactor: 1.2,
    staff: [
      { key: 'owner', name: 'Bilal Ahmed', services: 'all' },
      { key: 'second', name: 'Shahid Mehmood', services: ['haircut', 'skin-fade', 'hot-shave'] },
    ],
  },
  {
    key: 'johar-town-grooming',
    name: 'Johar Town Grooming Co.',
    slug: 'johar-town-grooming-co',
    description:
      'Friendly neighbourhood barbers in Johar Town. Great value cuts for the whole family.',
    phone: '+924235710003',
    address: '45-R1 Block R1, Johar Town',
    city: 'Lahore',
    area: 'Johar Town',
    lat: 31.4697,
    lng: 74.2728,
    status: 'approved',
    autoConfirm: false,
    hours: weeklyHours(null),
    serviceKeys: ['haircut', 'kids-cut', 'beard-trim', 'facial', 'beard-colour'],
    priceFactor: 0.8,
    staff: [
      { key: 'owner', name: 'Hamza Sheikh', services: 'all' },
      { key: 'second', name: 'Waqas Butt', services: ['haircut', 'kids-cut', 'beard-trim'] },
    ],
  },
  {
    key: 'clifton-classic',
    name: 'Clifton Classic Barbers',
    slug: 'clifton-classic-barbers',
    description: 'Seaside classic barbershop in Clifton, open late and on Sunday afternoons.',
    phone: '+922135710004',
    address: 'Shop 7, Boat Basin, Block 5 Clifton',
    city: 'Karachi',
    area: 'Clifton',
    lat: 24.8138,
    lng: 67.03,
    status: 'approved',
    autoConfirm: true,
    hours: weeklyHours({ open: '14:00', close: '21:00' }),
    serviceKeys: ['haircut', 'skin-fade', 'beard-trim', 'hot-shave', 'hair-colour', 'beard-colour'],
    priceFactor: 1,
    staff: [
      { key: 'owner', name: 'Faisal Qureshi', services: 'all' },
      { key: 'second', name: 'Junaid Khan', services: ['haircut', 'skin-fade', 'beard-trim'] },
      { key: 'third', name: 'Arsalan Shah', services: ['beard-trim', 'hot-shave', 'beard-colour'] },
    ],
  },
  {
    key: 'sharp-and-co',
    name: 'Sharp & Co.',
    slug: 'sharp-and-co',
    description: 'Precision cuts and beard sculpting in DHA Phase 6, Karachi.',
    phone: '+922135710005',
    address: '21-C Khayaban-e-Bukhari, DHA Phase 6',
    city: 'Karachi',
    area: 'DHA Phase 6',
    lat: 24.7947,
    lng: 67.0646,
    status: 'approved',
    autoConfirm: false,
    hours: weeklyHours(null),
    serviceKeys: [
      'haircut',
      'skin-fade',
      'beard-trim',
      'hot-shave',
      'charcoal-facial',
      'hair-colour',
      'beard-colour',
    ],
    priceFactor: 1.15,
    staff: [
      { key: 'owner', name: 'Imran Siddiqui', services: 'all' },
      {
        key: 'second',
        name: 'Saad Hussain',
        services: ['haircut', 'skin-fade', 'beard-trim', 'hot-shave'],
      },
      { key: 'third', name: 'Talha Yousuf', services: ['haircut', 'beard-trim'], isActive: false },
    ],
  },
  {
    key: 'gulshan-grooming',
    name: 'Gulshan Grooming Lounge',
    slug: 'gulshan-grooming-lounge',
    description: 'Affordable grooming lounge in Gulshan-e-Iqbal with facials and colour.',
    phone: '+922135710006',
    address: 'Block 13-D, University Road, Gulshan-e-Iqbal',
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    lat: 24.918,
    lng: 67.0971,
    status: 'approved',
    autoConfirm: false,
    hours: weeklyHours(null),
    serviceKeys: ['haircut', 'kids-cut', 'beard-trim', 'facial', 'hair-colour'],
    priceFactor: 0.85,
    staff: [
      { key: 'owner', name: 'Kashif Raza', services: 'all' },
      { key: 'second', name: 'Fahad Iqbal', services: ['haircut', 'kids-cut', 'beard-trim'] },
    ],
  },
  {
    key: 'model-town-barbers',
    name: 'Model Town Barbers',
    slug: 'model-town-barbers',
    description: 'New barbershop in Model Town, waiting for approval.',
    phone: '+924235710007',
    address: '9-G Link Road, Model Town',
    city: 'Lahore',
    area: 'Model Town',
    lat: 31.484,
    lng: 74.326,
    status: 'pending',
    autoConfirm: false,
    hours: weeklyHours(null),
    serviceKeys: ['haircut', 'beard-trim', 'facial'],
    priceFactor: 0.9,
    staff: [{ key: 'owner', name: 'Adnan Malik', services: 'all' }],
  },
];

/** Shop-wide holiday and one staff day off, as day offsets from today (shop-local). */
export const TIME_OFF = [
  { shopKey: 'clifton-classic', staffKey: null, dayOffset: 10, reason: 'Public holiday' },
  { shopKey: 'fade-studio', staffKey: 'second', dayOffset: 3, reason: 'Personal day off' },
] as const;

export const REVIEW_COMMENTS = [
  'Great fade, very clean work. Will come back.',
  'Friendly staff and on time. Highly recommended.',
  'Good haircut but I had to wait a bit.',
  'Best beard trim in town!',
  'Relaxing facial and a spotless shop.',
  'Decent service for the price.',
  'Exactly the cut I asked for. Thanks!',
  'Professional and quick. The hot towel shave was amazing.',
] as const;

export const BOOKING_NOTES = [
  'Please keep the top a bit longer.',
  'First visit, recommended by a friend.',
  'Running 5 minutes late maybe.',
] as const;

export const CANCEL_REASONS = [
  'Something came up at work.',
  'Barber unavailable, sorry for the inconvenience.',
  'Travelling out of city.',
] as const;

export const WALK_IN_NAMES = ['Walk-in: Kamran', 'Walk-in: Asif', 'Walk-in: Nadeem'] as const;

/** Final shop price for a menu item: multiplier, rounded to Rs 50, clamped to 300–3,500. */
export function shopPrice(base: number, factor: number): number {
  const rounded = Math.round((base * factor) / 50) * 50;
  return Math.min(3500, Math.max(300, rounded));
}
