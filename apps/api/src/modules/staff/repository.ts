import type { StaffMember } from '@barber/shared';
import { and, asc, count, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookings, services, staff, staffServices } from '../../db/schema';

export type StaffRow = {
  id: string;
  shopId: string;
  userId: string | null;
  isActive: boolean;
  photoPublicId: string | null;
};

/** The shop's staff with the services each offers. Active first, then by name. */
export async function listStaffMembers(
  db: DbOrTx,
  shopId: string,
  ids?: readonly string[],
): Promise<StaffMember[]> {
  const rows = await db
    .select({
      id: staff.id,
      name: staff.name,
      photoUrl: staff.photoUrl,
      isActive: staff.isActive,
      userId: staff.userId,
    })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), ids ? inArray(staff.id, [...ids]) : undefined))
    .orderBy(desc(staff.isActive), asc(staff.name));
  if (rows.length === 0) return [];
  const links = await db
    .select({ staffId: staffServices.staffId, id: services.id, name: services.name })
    .from(staffServices)
    .innerJoin(services, eq(services.id, staffServices.serviceId))
    .where(
      inArray(
        staffServices.staffId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(services.sortOrder), asc(services.name));
  return rows.map(({ userId, ...row }) => {
    const offered = links.filter((l) => l.staffId === row.id).map(({ id, name }) => ({ id, name }));
    return {
      ...row,
      isOwner: userId !== null,
      serviceIds: offered.map((s) => s.id),
      services: offered,
    };
  });
}

export async function staffRowsById(db: DbOrTx, ids: readonly string[]): Promise<StaffRow[]> {
  if (ids.length === 0) return [];
  return db
    .select({
      id: staff.id,
      shopId: staff.shopId,
      userId: staff.userId,
      isActive: staff.isActive,
      photoPublicId: staff.photoPublicId,
    })
    .from(staff)
    .where(inArray(staff.id, [...ids]));
}

export async function serviceRows(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: services.id, shopId: services.shopId })
    .from(services)
    .where(inArray(services.id, [...ids]));
}

export async function insertStaff(
  db: DbOrTx,
  row: { shopId: string; name: string; photoUrl: string | null; photoPublicId: string | null },
): Promise<string> {
  const [created] = await db
    .insert(staff)
    .values({ ...row, isActive: true })
    .returning({ id: staff.id });
  if (!created) throw new Error('insertStaff returned no row');
  return created.id;
}

export async function updateStaff(
  db: DbOrTx,
  id: string,
  patch: Partial<{
    name: string;
    isActive: boolean;
    photoUrl: string | null;
    photoPublicId: string | null;
  }>,
): Promise<void> {
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) values[key] = value;
  }
  if (Object.keys(values).length === 0) return;
  await db.update(staff).set(values).where(eq(staff.id, id));
}

/** Replaces the whole service set of one staff member. */
export async function replaceServices(
  db: DbOrTx,
  staffId: string,
  serviceIds: readonly string[],
): Promise<void> {
  await db.delete(staffServices).where(eq(staffServices.staffId, staffId));
  if (serviceIds.length > 0) {
    await db.insert(staffServices).values(serviceIds.map((serviceId) => ({ staffId, serviceId })));
  }
}

/** Active staff of the shop other than `exceptId`. */
export async function countOtherActive(
  db: DbOrTx,
  shopId: string,
  exceptId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.isActive, true), ne(staff.id, exceptId)));
  return row?.n ?? 0;
}

export async function hasBookings(db: DbOrTx, staffId: string): Promise<boolean> {
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(bookings)
    .where(eq(bookings.staffId, staffId))
    .limit(1);
  return row !== undefined;
}

export async function deleteStaff(db: DbOrTx, id: string): Promise<void> {
  await db.delete(staff).where(eq(staff.id, id));
}
