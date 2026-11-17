import type { SeedShopInput } from './bookings';
import { SERVICE_MENU, SHOPS, TIME_OFF, shopPrice, type SeedShop } from './data';

export const SEED_TIMEZONE = 'Asia/Karachi';
export const DEFAULT_SEED = 20261117;

/** A shop's priced service menu, in display order. */
export function shopMenu(shop: SeedShop) {
  return shop.serviceKeys.map((key, sortOrder) => {
    const base = SERVICE_MENU.find((s) => s.key === key);
    if (!base) throw new Error(`Unknown seed service ${key}`);
    return { ...base, price: shopPrice(base.price, shop.priceFactor), sortOrder };
  });
}

/** Service keys a staff member offers ('all' = every service of the shop). */
export function staffServiceKeys(services: string[] | 'all', shopServiceKeys: string[]): string[] {
  return services === 'all' ? shopServiceKeys : services.filter((k) => shopServiceKeys.includes(k));
}

export const APPROVED_SHOPS = SHOPS.filter((s) => s.status === 'approved');

/** Inputs for buildSeedBookings, derived from the static data (no database needed). */
export function bookingShopInputs(): SeedShopInput[] {
  return APPROVED_SHOPS.map((shop) => ({
    key: shop.key,
    timezone: SEED_TIMEZONE,
    autoConfirm: shop.autoConfirm,
    hours: shop.hours,
    services: shopMenu(shop).map((s) => ({
      key: s.key,
      name: s.name,
      durationMin: s.durationMin,
      price: s.price,
    })),
    staff: shop.staff.map((member) => ({
      key: member.key,
      serviceKeys: staffServiceKeys(member.services, shop.serviceKeys),
      isActive: member.isActive ?? true,
    })),
    closedDayOffsets: TIME_OFF.filter((t) => t.shopKey === shop.key && !t.staffKey).map(
      (t) => t.dayOffset,
    ),
    staffOffDays: TIME_OFF.filter((t) => t.shopKey === shop.key && t.staffKey).map((t) => ({
      staffKey: t.staffKey!,
      dayOffset: t.dayOffset,
    })),
  }));
}
