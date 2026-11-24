import { randomUUID } from 'node:crypto';
import type {
  AdminCategory,
  AdminCity,
  CreateCatalogBody,
  UpdateCatalogBody,
} from '@barber/shared';
import type { Db } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { isUniqueViolation } from '../../../lib/pgErrors';
import { slugify } from '../../shops/slug';
import { logAdminAction } from '../audit';
import * as repo from './repository';

/** Slug for a category or city name. `slugify` answers `shop` for non-Latin names; those get a random suffix. */
function catalogSlug(name: string, fallback: string): string {
  const slug = slugify(name);
  return slug === 'shop' && !/shop/i.test(name)
    ? `${fallback}-${randomUUID().slice(0, 8)}`
    : slug.slice(0, 60);
}

const CATEGORY_UNIQUES = ['categories_name_unique', 'categories_slug_unique'];
const CITY_UNIQUES = ['cities_name_lower_unique', 'cities_slug_unique'];
const clashed = (error: unknown, names: string[]) =>
  names.some((name) => isUniqueViolation(error, name));

const categoryExists = () =>
  new AppError(409, 'CATEGORY_EXISTS', 'A category with this name already exists');
const cityExists = () => new AppError(409, 'CITY_EXISTS', 'A city with this name already exists');

/**
 * Categories and cities shown in the search filters (task 9.7). No deletes: deactivating hides an item from the
 * public lists. A pre-check gives a clean 409; the unique indexes catch a parallel duplicate.
 */
export function createCatalogService({ db }: { db: Db }) {
  async function createCategory(adminId: string, body: CreateCatalogBody): Promise<AdminCategory> {
    const slug = catalogSlug(body.name, 'category');
    if (await repo.categoryClash(db, body.name, slug)) throw categoryExists();
    let id: string;
    try {
      id = await db.transaction(async (tx) => {
        const newId = await repo.insertCategory(tx, {
          name: body.name,
          slug,
          sortOrder: body.sortOrder,
        });
        await logAdminAction(tx, {
          adminId,
          action: 'category.create',
          targetType: 'category',
          targetId: newId,
          label: body.name,
        });
        return newId;
      });
    } catch (error) {
      if (clashed(error, CATEGORY_UNIQUES)) throw categoryExists();
      throw error;
    }
    return (await repo.findCategory(db, id))!;
  }

  async function updateCategory(
    adminId: string,
    id: string,
    body: UpdateCatalogBody,
  ): Promise<AdminCategory> {
    const current = await repo.findCategory(db, id);
    if (!current) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    const slug = body.name ? catalogSlug(body.name, 'category') : undefined;
    if (body.name && slug && (await repo.categoryClash(db, body.name, slug, id))) {
      throw categoryExists();
    }
    try {
      await db.transaction(async (tx) => {
        await repo.updateCategory(tx, id, {
          ...(body.name ? { name: body.name, slug } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        });
        await logAdminAction(tx, {
          adminId,
          action: 'category.update',
          targetType: 'category',
          targetId: id,
          label: body.name ?? current.name,
          details: { changes: body, ...(body.name ? { from: current.name } : {}) },
        });
      });
    } catch (error) {
      if (clashed(error, CATEGORY_UNIQUES)) throw categoryExists();
      throw error;
    }
    return (await repo.findCategory(db, id))!;
  }

  async function createCity(adminId: string, body: CreateCatalogBody): Promise<AdminCity> {
    const slug = catalogSlug(body.name, 'city');
    if (await repo.cityClash(db, body.name, slug)) throw cityExists();
    let id: string;
    try {
      id = await db.transaction(async (tx) => {
        const newId = await repo.insertCity(tx, {
          name: body.name,
          slug,
          sortOrder: body.sortOrder,
        });
        await logAdminAction(tx, {
          adminId,
          action: 'city.create',
          targetType: 'city',
          targetId: newId,
          label: body.name,
        });
        return newId;
      });
    } catch (error) {
      if (clashed(error, CITY_UNIQUES)) throw cityExists();
      throw error;
    }
    return (await repo.findCity(db, id))!;
  }

  /** Renaming a city also renames it on every shop that used the old name, in the same transaction. */
  async function updateCity(
    adminId: string,
    id: string,
    body: UpdateCatalogBody,
  ): Promise<AdminCity> {
    const current = await repo.findCity(db, id);
    if (!current) throw new AppError(404, 'CITY_NOT_FOUND', 'City not found');
    const renamed = body.name !== undefined && body.name !== current.name;
    const slug = renamed ? catalogSlug(body.name!, 'city') : undefined;
    if (renamed && slug && (await repo.cityClash(db, body.name!, slug, id))) throw cityExists();
    try {
      await db.transaction(async (tx) => {
        await repo.updateCity(tx, id, {
          ...(renamed ? { name: body.name, slug } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        });
        const shopsUpdated = renamed ? await repo.renameShopCity(tx, current.name, body.name!) : 0;
        await logAdminAction(tx, {
          adminId,
          action: 'city.update',
          targetType: 'city',
          targetId: id,
          label: body.name ?? current.name,
          details: {
            changes: body,
            ...(renamed ? { from: current.name, to: body.name, shopsUpdated } : {}),
          },
        });
      });
    } catch (error) {
      if (clashed(error, CITY_UNIQUES)) throw cityExists();
      throw error;
    }
    return (await repo.findCity(db, id))!;
  }

  return {
    listCategories: () => repo.listCategories(db),
    createCategory,
    updateCategory,
    listCities: () => repo.listCities(db),
    createCity,
    updateCity,
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
