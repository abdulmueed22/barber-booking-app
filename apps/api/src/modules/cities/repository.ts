import type { City } from '@barber/shared';
import { asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { cities } from '../../db/schema';

/** Active cities in admin order (task 9.7): suggestions for the barber's address form. */
export async function listActiveCities(db: DbOrTx): Promise<City[]> {
  return db
    .select({ id: cities.id, name: cities.name, slug: cities.slug })
    .from(cities)
    .where(eq(cities.isActive, true))
    .orderBy(asc(cities.sortOrder), asc(cities.name));
}
