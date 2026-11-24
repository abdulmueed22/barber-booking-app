import type { AdminCategory, AdminCity } from '@barber/shared';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../../db/client';
import { categories, cities, services, shops } from '../../../db/schema';

// ---- categories ----

const serviceCount = sql<number>`(SELECT count(*)::int FROM ${services} s WHERE s.category_id = ${categories.id})`;

const categoryColumns = {
  id: categories.id,
  name: categories.name,
  slug: categories.slug,
  sortOrder: categories.sortOrder,
  isActive: categories.isActive,
  serviceCount,
};

const toCategory = (r: AdminCategory): AdminCategory => ({
  ...r,
  serviceCount: Number(r.serviceCount),
});

export async function listCategories(db: DbOrTx): Promise<AdminCategory[]> {
  const rows = await db
    .select(categoryColumns)
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows.map(toCategory);
}

export async function findCategory(db: DbOrTx, id: string): Promise<AdminCategory | undefined> {
  const [row] = await db.select(categoryColumns).from(categories).where(eq(categories.id, id));
  return row ? toCategory(row) : undefined;
}

/** A category with this name or slug other than `exceptId` (names are unique case-insensitively). */
export async function categoryClash(
  db: DbOrTx,
  name: string,
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        sql`(lower(${categories.name}) = lower(${name}) OR ${categories.slug} = ${slug})`,
        exceptId ? ne(categories.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function insertCategory(
  tx: DbTx,
  values: { name: string; slug: string; sortOrder: number },
): Promise<string> {
  const [row] = await tx.insert(categories).values(values).returning({ id: categories.id });
  return row!.id;
}

export async function updateCategory(
  tx: DbTx,
  id: string,
  values: Partial<{ name: string; slug: string; sortOrder: number; isActive: boolean }>,
): Promise<void> {
  await tx
    .update(categories)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(categories.id, id));
}

// ---- cities ----

/** Shops whose free-text city matches a city row (case-insensitive, trimmed). */
const cityMatch = sql`lower(trim(${shops.city})) = lower(${cities.name})`;
const shopCount = sql<number>`(SELECT count(*)::int FROM ${shops} WHERE ${cityMatch})`;

const cityColumns = {
  id: cities.id,
  name: cities.name,
  slug: cities.slug,
  sortOrder: cities.sortOrder,
  isActive: cities.isActive,
  shopCount,
};

const toCity = (r: AdminCity): AdminCity => ({ ...r, shopCount: Number(r.shopCount) });

export async function listCities(db: DbOrTx): Promise<AdminCity[]> {
  const rows = await db
    .select(cityColumns)
    .from(cities)
    .orderBy(asc(cities.sortOrder), asc(cities.name));
  return rows.map(toCity);
}

export async function findCity(db: DbOrTx, id: string): Promise<AdminCity | undefined> {
  const [row] = await db.select(cityColumns).from(cities).where(eq(cities.id, id));
  return row ? toCity(row) : undefined;
}

export async function cityClash(
  db: DbOrTx,
  name: string,
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: cities.id })
    .from(cities)
    .where(
      and(
        sql`(lower(${cities.name}) = lower(${name}) OR ${cities.slug} = ${slug})`,
        exceptId ? ne(cities.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function insertCity(
  tx: DbTx,
  values: { name: string; slug: string; sortOrder: number },
): Promise<string> {
  const [row] = await tx.insert(cities).values(values).returning({ id: cities.id });
  return row!.id;
}

export async function updateCity(
  tx: DbTx,
  id: string,
  values: Partial<{ name: string; slug: string; sortOrder: number; isActive: boolean }>,
): Promise<void> {
  await tx
    .update(cities)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(cities.id, id));
}

/** Renames the free-text city on every shop that used the old name. Returns how many changed. */
export async function renameShopCity(tx: DbTx, from: string, to: string): Promise<number> {
  const rows = await tx
    .update(shops)
    .set({ city: to, updatedAt: sql`now()` })
    .where(sql`lower(trim(${shops.city})) = lower(${from})`)
    .returning({ id: shops.id });
  return rows.length;
}
