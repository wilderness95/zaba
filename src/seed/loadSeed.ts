import { eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import type { Db } from '@/db/client';
import {
  ingredients,
  meta,
  products,
  recipeIngredients,
  recipes,
  settings,
  substitutionGroups,
} from '@/db/schema';
import { DEFAULT_SETTINGS } from '@/domain/settings';
import { SEED_VERSION, seedData } from './data';
import type { SeedData } from './types';
import { validateSeed } from './validateSeed';

const SEED_VERSION_KEY = 'seed_version';
/** Keeps each INSERT well below SQLite's bound-parameter limit. */
const CHUNK = 20;

export interface SeedResult {
  applied: boolean;
  version: number;
}

/**
 * Loads the seed JSON into the database when the stored seed version differs (or when forced).
 * Seed rows are upserted; rows the user created or edited (source = 'user') are never overwritten.
 */
export function loadSeed(db: Db, options: { force?: boolean; data?: SeedData; version?: number } = {}): SeedResult {
  const data = options.data ?? seedData;
  const version = options.version ?? SEED_VERSION;

  const current = db.select().from(meta).where(eq(meta.key, SEED_VERSION_KEY)).get();
  if (!options.force && current?.value === String(version)) {
    ensureSettings(db);
    return { applied: false, version };
  }

  const errors = validateSeed(data);
  if (errors.length > 0) {
    throw new Error(`Hibás seed adatok:\n${errors.join('\n')}`);
  }

  db.transaction((tx) => {
    upsertSeedRows(
      tx,
      ingredients,
      data.ingredients.map((i) => ({
        id: i.id,
        name: i.name,
        aliases: i.aliases,
        category: i.category,
        defaultUnit: i.default_unit,
        unitWeightG: i.unit_weight_g,
        density: i.density,
        shelfLifeDays: i.shelf_life_days,
        shelfLifeOpenedDays: i.shelf_life_opened_days,
        storage: i.storage,
        isStaple: i.is_staple,
        typicalPackageQty: i.typical_package_qty,
        kcalPer100: i.kcal_per_100,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        avgPriceHufPerUnit: i.avg_price_huf_per_unit,
        source: 'seed' as const,
      })),
    );

    upsertSeedRows(
      tx,
      substitutionGroups,
      data.substitutionGroups.map((g) => ({
        id: g.id,
        name: g.name,
        ingredientIds: g.ingredient_ids,
        source: 'seed' as const,
      })),
    );

    upsertSeedRows(
      tx,
      recipes,
      data.recipes.map((r) => ({
        id: r.id,
        name: r.name,
        servings: r.servings,
        activeMinutes: r.active_minutes,
        totalMinutes: r.total_minutes,
        equipment: r.equipment,
        tags: r.tags,
        mealTypes: r.meal_types,
        dietFlags: r.diet_flags,
        steps: r.steps,
        leftoverFriendly: r.leftover_friendly,
        maxLeftoverDays: r.max_leftover_days,
        source: 'seed' as const,
      })),
    );

    // Replace the ingredient lists of recipes that are still seed-owned.
    const seedRecipeIds = tx
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.source, 'seed'))
      .all()
      .map((r) => r.id);
    const seedOwned = new Set(seedRecipeIds);
    if (seedRecipeIds.length > 0) {
      for (const ids of chunk(seedRecipeIds, 500)) {
        tx.delete(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)).run();
      }
      const rows = data.recipes
        .filter((r) => seedOwned.has(r.id))
        .flatMap((r) =>
          r.ingredients.map((ri, position) => ({
            recipeId: r.id,
            position,
            ingredientId: ri.ingredient_id ?? null,
            substitutionGroupId: ri.substitution_group ?? null,
            qty: ri.qty,
            unit: ri.unit,
            optional: ri.optional ?? false,
          })),
        );
      for (const part of chunk(rows, CHUNK)) tx.insert(recipeIngredients).values(part).run();
    }

    upsertSeedRows(
      tx,
      products,
      data.products.map((p) => ({
        id: p.id,
        ingredientId: p.ingredient_id,
        name: p.name,
        packageQty: p.package_qty,
        unit: p.unit,
        priceHuf: p.price_huf,
        kcalPer100: p.kcal_per_100,
        protein: p.protein,
        carbs: p.carbs,
        fat: p.fat,
        barcode: p.barcode,
        favorite: p.favorite,
        source: 'seed' as const,
      })),
    );

    tx.insert(meta)
      .values({ key: SEED_VERSION_KEY, value: String(version) })
      .onConflictDoUpdate({ target: meta.key, set: { value: String(version) } })
      .run();
  });

  ensureSettings(db);
  return { applied: true, version };
}

function ensureSettings(db: Db) {
  db.insert(settings).values({ id: 'default', data: DEFAULT_SETTINGS }).onConflictDoNothing().run();
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** INSERT … ON CONFLICT(id) DO UPDATE, but only where the existing row is still seed-owned. */
function upsertSeedRows<T extends SQLiteTable & { id: SQLiteColumn; source: SQLiteColumn }>(
  tx: Tx,
  table: T,
  rows: Record<string, unknown>[],
) {
  if (rows.length === 0) return;
  const columns = table as unknown as Record<string, SQLiteColumn>;
  const keys = Object.keys(rows[0]!).filter((k) => k !== 'id');
  const set: Record<string, SQL> = Object.fromEntries(
    keys.map((k) => [k, sql.raw(`excluded."${columns[k]!.name}"`)]),
  );
  set.updatedAt = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

  for (const part of chunk(rows, CHUNK)) {
    tx.insert(table)
      .values(part as never)
      .onConflictDoUpdate({
        target: table.id,
        set: set as never,
        setWhere: sql`${table.source} = 'seed'`,
      })
      .run();
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
