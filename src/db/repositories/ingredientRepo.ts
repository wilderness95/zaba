import { asc, eq } from 'drizzle-orm';

import type { Unit, Storage } from '@/domain/types';
import { normalizeText } from '@/domain/search';
import type { Db } from '../client';
import { newId } from '../ids';
import { ingredients } from '../schema';

export type Ingredient = typeof ingredients.$inferSelect;

export function listIngredients(db: Db): Ingredient[] {
  return db.select().from(ingredients).orderBy(asc(ingredients.name)).all();
}

export function getIngredient(db: Db, id: string): Ingredient | undefined {
  return db.select().from(ingredients).where(eq(ingredients.id, id)).get();
}

export interface NewIngredientInput {
  name: string;
  defaultUnit: Unit;
  storage: Storage;
  category?: string;
  shelfLifeDays?: number | null;
  shelfLifeOpenedDays?: number | null;
  unitWeightG?: number | null;
}

/** Creates a user-defined ingredient (never touched by seed reloads). */
export function createIngredient(db: Db, input: NewIngredientInput): Ingredient {
  const slug = normalizeText(input.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = `u-${slug || 'alapanyag'}-${newId().slice(0, 8)}`;
  return db
    .insert(ingredients)
    .values({
      id,
      name: input.name.trim(),
      aliases: [],
      category: input.category ?? 'egyéb',
      defaultUnit: input.defaultUnit,
      storage: input.storage,
      shelfLifeDays: input.shelfLifeDays ?? null,
      shelfLifeOpenedDays: input.shelfLifeOpenedDays ?? null,
      unitWeightG: input.unitWeightG ?? null,
      source: 'user',
    })
    .returning()
    .get();
}
