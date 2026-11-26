import bcrypt from 'bcrypt';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { getTableName, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Db, DbTx } from '../client';
import {
  adminLogs,
  bookingServices,
  bookings,
  categories,
  chatMessages,
  cities,
  documentChunks,
  favourites,
  kbDocuments,
  notifications,
  passwordResetTokens,
  refreshTokens,
  reviewReports,
  reviews,
  services,
  shopHours,
  shopPhotos,
  shops,
  staff,
  staffServices,
  timeOff,
  users,
} from '../schema';
import { buildSeedBookings, seedReviewCreatedAt, shiftDate } from './bookings';
import {
  ADMIN,
  BARBERS,
  CATEGORIES,
  CITIES,
  CUSTOMERS,
  SHOPS,
  TIME_OFF,
  type SeedUser,
} from './data';
import { COVER_IMAGES, GALLERY_IMAGES, STAFF_IMAGES } from './images';
import { seedKnowledgeBase } from './knowledge-base';
import {
  APPROVED_SHOPS,
  DEFAULT_SEED,
  SEED_TIMEZONE,
  bookingShopInputs,
  shopMenu,
  staffServiceKeys,
} from './inputs';

/** Every application table. The seed truncates all of them before inserting. */
export const ALL_TABLES: PgTable[] = [
  adminLogs,
  bookingServices,
  bookings,
  categories,
  chatMessages,
  cities,
  documentChunks,
  favourites,
  kbDocuments,
  notifications,
  passwordResetTokens,
  refreshTokens,
  reviewReports,
  reviews,
  services,
  shopHours,
  shopPhotos,
  shops,
  staff,
  staffServices,
  timeOff,
  users,
];

export type SeedCounts = Record<string, number>;

export type RunSeedOptions = {
  now: Date;
  password: string;
  /** PRNG seed; the same value gives the same data for the same `now`. */
  seed?: number;
};

const BCRYPT_COST = 10;
const TIMEZONE = SEED_TIMEZONE;
const HOUR = 60 * 60_000;

/** Resets every application table and inserts the demo data, in one transaction. */
export async function runSeed(db: Db, options: RunSeedOptions): Promise<SeedCounts> {
  const passwordHash = await bcrypt.hash(options.password, BCRYPT_COST);
  await db.transaction(async (tx) => {
    await truncateAll(tx);
    await insertAll(tx, passwordHash, options);
  });
  return countRows(db);
}

async function truncateAll(tx: DbTx): Promise<void> {
  const names = ALL_TABLES.map((table) => `"${getTableName(table)}"`).join(', ');
  await tx.execute(sql.raw(`TRUNCATE ${names} RESTART IDENTITY CASCADE`));
}

function userRow(user: SeedUser, role: 'admin' | 'barber' | 'customer', passwordHash: string) {
  return {
    name: user.name,
    email: user.email,
    phone: user.phone,
    passwordHash,
    role,
    isActive: user.isActive ?? true,
    emailVerified: true,
  };
}

async function insertAll(tx: DbTx, passwordHash: string, options: RunSeedOptions): Promise<void> {
  const { now } = options;
  const today = formatInTimeZone(now, TIMEZONE, 'yyyy-MM-dd');

  // Users
  const [admin] = await tx
    .insert(users)
    .values(userRow(ADMIN, 'admin', passwordHash))
    .returning({ id: users.id });
  const barberRows = await tx
    .insert(users)
    .values(BARBERS.map((b) => userRow(b, 'barber', passwordHash)))
    .returning({ id: users.id, email: users.email });
  const customerRows = await tx
    .insert(users)
    .values(CUSTOMERS.map((c) => userRow(c, 'customer', passwordHash)))
    .returning({ id: users.id, email: users.email });
  const barberIds = BARBERS.map((b) => byEmail(barberRows, b.email));
  const customerIds = CUSTOMERS.map((c) => byEmail(customerRows, c.email));
  const adminId = admin!.id;

  // Categories
  const categoryRows = await tx
    .insert(categories)
    .values(CATEGORIES.map((c, i) => ({ name: c.name, slug: c.slug, sortOrder: i + 1 })))
    .returning({ id: categories.id, slug: categories.slug });
  const categoryId = (slug: string) => categoryRows.find((c) => c.slug === slug)!.id;

  // Cities
  await tx
    .insert(cities)
    .values(CITIES.map((name, i) => ({ name, slug: name.toLowerCase(), sortOrder: i + 1 })));

  // Shops
  const shopRows = await tx
    .insert(shops)
    .values(
      SHOPS.map((shop, i) => ({
        ownerId: barberIds[i]!,
        name: shop.name,
        slug: shop.slug,
        description: shop.description,
        phone: shop.phone,
        address: shop.address,
        city: shop.city,
        area: shop.area,
        lat: shop.lat,
        lng: shop.lng,
        coverUrl: shop.status === 'approved' ? COVER_IMAGES[i % COVER_IMAGES.length] : null,
        status: shop.status,
        submittedAt: new Date(now.getTime() - (61 - i) * 24 * HOUR),
        approvedAt:
          shop.status === 'approved' ? new Date(now.getTime() - (60 - i) * 24 * HOUR) : null,
        autoConfirm: shop.autoConfirm,
        timezone: TIMEZONE,
      })),
    )
    .returning({ id: shops.id, slug: shops.slug });
  const shopId = (key: string) => {
    const shop = SHOPS.find((s) => s.key === key)!;
    return shopRows.find((r) => r.slug === shop.slug)!.id;
  };

  // Opening hours: 7 rows per shop
  await tx.insert(shopHours).values(
    SHOPS.flatMap((shop) =>
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
        const hours = shop.hours[weekday];
        return {
          shopId: shopId(shop.key),
          weekday,
          opensAt: hours?.open ?? null,
          closesAt: hours?.close ?? null,
          isClosed: !hours,
        };
      }),
    ),
  );

  // Services
  const serviceIds = new Map<string, string>();
  for (const shop of SHOPS) {
    const menu = shopMenu(shop);
    const rows = await tx
      .insert(services)
      .values(
        menu.map((s) => ({
          shopId: shopId(shop.key),
          categoryId: categoryId(s.category),
          name: s.name,
          description: s.description,
          durationMin: s.durationMin,
          price: s.price,
          sortOrder: s.sortOrder,
        })),
      )
      .returning({ id: services.id, name: services.name });
    for (const s of menu)
      serviceIds.set(`${shop.key}:${s.key}`, rows.find((r) => r.name === s.name)!.id);
  }

  // Staff and the services each one offers
  const staffIds = new Map<string, string>();
  for (const [i, shop] of SHOPS.entries()) {
    const rows = await tx
      .insert(staff)
      .values(
        shop.staff.map((member, j) => ({
          shopId: shopId(shop.key),
          userId: j === 0 ? barberIds[i]! : null,
          name: member.name,
          photoUrl: shop.status === 'approved' ? STAFF_IMAGES[j % STAFF_IMAGES.length] : null,
          isActive: member.isActive ?? true,
        })),
      )
      .returning({ id: staff.id, name: staff.name });
    for (const member of shop.staff) {
      staffIds.set(`${shop.key}:${member.key}`, rows.find((r) => r.name === member.name)!.id);
    }
    await tx.insert(staffServices).values(
      shop.staff.flatMap((member) =>
        staffServiceKeys(member.services, shop.serviceKeys).map((key) => ({
          staffId: staffIds.get(`${shop.key}:${member.key}`)!,
          serviceId: serviceIds.get(`${shop.key}:${key}`)!,
        })),
      ),
    );
  }

  // Time off (whole shop-local days)
  await tx.insert(timeOff).values(
    TIME_OFF.map((t) => {
      const date = shiftDate(today, t.dayOffset);
      return {
        shopId: shopId(t.shopKey),
        staffId: t.staffKey ? staffIds.get(`${t.shopKey}:${t.staffKey}`)! : null,
        startsAt: fromZonedTime(`${date}T00:00:00`, TIMEZONE),
        endsAt: fromZonedTime(`${shiftDate(date, 1)}T00:00:00`, TIMEZONE),
        reason: t.reason,
      };
    }),
  );

  // Gallery photos for approved shops; one hidden photo for the moderation queue
  const approved = APPROVED_SHOPS;
  await tx.insert(shopPhotos).values(
    approved.flatMap((shop, i) => {
      const count = i % 2 === 0 ? 4 : 3;
      return Array.from({ length: count }, (_, j) => ({
        shopId: shopId(shop.key),
        url: GALLERY_IMAGES[(i * 3 + j) % GALLERY_IMAGES.length]!,
        sortOrder: j,
        isHidden: i === 1 && j === count - 1,
      }));
    }),
  );

  // Bookings, their services and reviews
  const seedBookings = buildSeedBookings({
    now,
    seed: options.seed ?? DEFAULT_SEED,
    activeCustomerCount: CUSTOMERS.filter((c) => c.isActive !== false).length,
    shops: bookingShopInputs(),
  });

  const bookingRows = seedBookings.map((b) => ({
    id: crypto.randomUUID(),
    customerId: b.customerIndex === null ? null : customerIds[b.customerIndex]!,
    shopId: shopId(b.shopKey),
    staffId: staffIds.get(`${b.shopKey}:${b.staffKey}`)!,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    status: b.status,
    totalPrice: b.totalPrice,
    note: b.note,
    cancelReason: b.cancelReason,
    cancelledBy: b.cancelledBy,
    cancelledAt: b.cancelledAt,
    isWalkIn: b.isWalkIn,
    walkInName: b.walkInName,
    createdAt: new Date(Math.min(b.startsAt.getTime() - 3 * 24 * HOUR, now.getTime())),
  }));
  await tx.insert(bookings).values(bookingRows);
  await tx.insert(bookingServices).values(
    seedBookings.flatMap((b, i) =>
      b.services.map((s) => ({
        bookingId: bookingRows[i]!.id,
        serviceId: serviceIds.get(`${b.shopKey}:${s.key}`)!,
        serviceName: s.name,
        priceAtBooking: s.price,
        durationAtBooking: s.durationMin,
      })),
    ),
  );

  const reviewRows = seedBookings.flatMap((b, i) => {
    if (!b.review) return [];
    const row = bookingRows[i]!;
    return [
      {
        id: crypto.randomUUID(),
        bookingId: row.id,
        customerId: row.customerId!,
        shopId: row.shopId,
        rating: b.review.rating,
        comment: b.review.comment,
        createdAt: seedReviewCreatedAt(b, now),
        barberReply: null as string | null,
        barberRepliedAt: null as Date | null,
        isHidden: false,
        reportCount: 0,
      },
    ];
  });
  // Two barber replies on the main demo shop, one reported review, one hidden review.
  const fadeStudioId = shopId('fade-studio');
  reviewRows
    .filter((r) => r.shopId === fadeStudioId)
    .slice(0, 2)
    .forEach((r) => {
      r.barberReply = 'Thanks for visiting Fade Studio. See you next time!';
      r.barberRepliedAt = new Date(Math.min(r.createdAt.getTime() + 2 * HOUR, now.getTime()));
    });
  const reported = reviewRows.find((r) => r.shopId !== fadeStudioId);
  const hidden = reviewRows.filter((r) => r.shopId !== fadeStudioId)[1];
  if (!reported || !hidden) throw new Error('Seed needs at least two reviews outside Fade Studio');
  reported.reportCount = 2;
  hidden.isHidden = true;
  await tx.insert(reviews).values(reviewRows);
  const reporters = customerIds.filter((id) => id !== reported.customerId).slice(0, 2);
  await tx.insert(reviewReports).values(
    reporters.map((userId, i) => ({
      reviewId: reported.id,
      userId,
      reason: i === 0 ? 'Spam or advertising' : 'Offensive language',
    })),
  );

  // Ratings from non-hidden reviews (FR-REV-02)
  await tx.execute(sql`
    update shops s
    set avg_rating = r.avg_rating, review_count = r.review_count
    from (
      select shop_id, round(avg(rating)::numeric, 2) as avg_rating, count(*)::int as review_count
      from reviews where not is_hidden group by shop_id
    ) r
    where r.shop_id = s.id`);

  // Favourites, notifications, admin logs
  const mainCustomer = customerIds[0]!;
  await tx.insert(favourites).values(
    ['gentlemens-cut', 'clifton-classic', 'sharp-and-co'].map((key) => ({
      customerId: mainCustomer,
      shopId: shopId(key),
    })),
  );
  const mainBarber = barberIds[0]!;
  await tx.insert(notifications).values([
    {
      userId: mainBarber,
      type: 'booking_created',
      title: 'New booking',
      body: 'You have a new booking for tomorrow.',
      link: '/barber/bookings',
    },
    {
      userId: mainBarber,
      type: 'review_received',
      title: 'New review',
      body: 'A customer left a 5-star review.',
      link: '/barber/reviews',
    },
    {
      userId: mainCustomer,
      type: 'booking_confirmed',
      title: 'Booking confirmed',
      body: 'Your booking at Fade Studio is confirmed.',
      link: '/account/bookings',
    },
    {
      userId: mainCustomer,
      type: 'booking_reminder',
      title: 'Upcoming booking',
      body: 'Reminder: you have a booking in 2 days.',
      link: '/account/bookings',
      readAt: new Date(now.getTime() - HOUR),
    },
  ]);
  await tx.insert(adminLogs).values(
    approved.map((shop) => ({
      adminId,
      action: 'shop.approve',
      targetType: 'shop',
      targetId: shopId(shop.key),
      // Same shape as task 9.1's logAdminAction, so the activity log shows a label.
      details: { label: shop.name, from: 'pending', to: 'approved' },
    })),
  );
  // Phase 10: the chatbot knowledge base (indexed later by `npm run chat:index`).
  await seedKnowledgeBase(tx, adminId);
}

function byEmail(rows: { id: string; email: string }[], email: string): string {
  const row = rows.find((r) => r.email === email);
  if (!row) throw new Error(`Seed user ${email} was not inserted`);
  return row.id;
}

async function countRows(db: Db): Promise<SeedCounts> {
  const counts: SeedCounts = {};
  for (const table of ALL_TABLES) {
    const name = getTableName(table);
    const result = await db.execute<{ count: number }>(
      sql.raw(`select count(*)::int as count from "${name}"`),
    );
    counts[name] = result.rows[0]?.count ?? 0;
  }
  return counts;
}
