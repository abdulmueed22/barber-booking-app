import type { ServiceItem, UpdateServiceBody } from '@barber/shared';
import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookingServices, categories, services, staff, staffServices } from '../../db/schema';

/** The shop's services (hidden ones included), by sort order then name. Optionally only some ids. */
export async function listServiceItems(
  db: DbOrTx,
  shopId: string,
  ids?: readonly string[],
): Promise<ServiceItem[]> {
  const rows = await db
    .select({
      id: services.id,
      name: services.name,
      description: services.description,
      categoryId: services.categoryId,
      categoryName: categories.name,
      durationMin: services.durationMin,
      price: services.price,
      isActive: services.isActive,
      sortOrder: services.sortOrder,
    })
    .from(services)
    .leftJoin(categories, eq(categories.id, services.categoryId))
    .where(and(eq(services.shopId, shopId), ids ? inArray(services.id, [...ids]) : undefined))
    .orderBy(asc(services.sortOrder), asc(services.name));
  if (rows.length === 0) return [];
  const links = await db
    .select({ serviceId: staffServices.serviceId, staffId: staffServices.staffId })
    .from(staffServices)
    .where(
      inArray(
        staffServices.serviceId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((row) => ({
    ...row,
    staffIds: links.filter((l) => l.serviceId === row.id).map((l) => l.staffId),
  }));
}

export async function serviceRows(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: services.id, shopId: services.shopId, categoryId: services.categoryId })
    .from(services)
    .where(inArray(services.id, [...ids]));
}

export async function shopServiceIds(db: DbOrTx, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ id: services.id })
    .from(services)
    .where(eq(services.shopId, shopId));
  return rows.map((r) => r.id);
}

export async function isActiveCategory(db: DbOrTx, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.isActive, true)));
  return row !== undefined;
}

export async function activeStaffIds(db: DbOrTx, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.isActive, true)));
  return rows.map((r) => r.id);
}

export async function staffRows(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: staff.id, shopId: staff.shopId })
    .from(staff)
    .where(inArray(staff.id, [...ids]));
}

export async function nextSortOrder(db: DbOrTx, shopId: string): Promise<number> {
  const [row] = await db
    .select({ top: max(services.sortOrder) })
    .from(services)
    .where(eq(services.shopId, shopId));
  return row?.top === null || row?.top === undefined ? 0 : row.top + 1;
}

export async function insertService(
  db: DbOrTx,
  row: {
    shopId: string;
    name: string;
    description?: string;
    categoryId?: string | null;
    durationMin: number;
    price: number;
    isActive: boolean;
    sortOrder: number;
  },
): Promise<string> {
  const [created] = await db.insert(services).values(row).returning({ id: services.id });
  if (!created) throw new Error('insertService returned no row');
  return created.id;
}

export async function linkStaff(
  db: DbOrTx,
  links: readonly { staffId: string; serviceId: string }[],
): Promise<void> {
  if (links.length === 0) return;
  await db
    .insert(staffServices)
    .values([...links])
    .onConflictDoNothing();
}

export async function updateService(
  db: DbOrTx,
  id: string,
  patch: UpdateServiceBody,
): Promise<void> {
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) values[key] = value;
  }
  await db.update(services).set(values).where(eq(services.id, id));
}

export async function hasBookings(db: DbOrTx, serviceId: string): Promise<boolean> {
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(bookingServices)
    .where(eq(bookingServices.serviceId, serviceId))
    .limit(1);
  return row !== undefined;
}

export async function deleteService(db: DbOrTx, id: string): Promise<void> {
  await db.delete(services).where(eq(services.id, id));
}

export async function setSortOrder(db: DbOrTx, ids: readonly string[]): Promise<void> {
  for (const [index, id] of ids.entries()) {
    await db.update(services).set({ sortOrder: index }).where(eq(services.id, id));
  }
}
