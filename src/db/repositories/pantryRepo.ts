import { asc, eq, sql } from 'drizzle-orm';

import type { Storage, Unit } from '@/domain/types';
import type { Db } from '../client';
import { newId } from '../ids';
import { ingredients, pantryItems } from '../schema';

export type PantryItem = typeof pantryItems.$inferSelect;

export interface PantryRow extends PantryItem {
  ingredientName: string;
  category: string;
  isStaple: boolean;
  shelfLifeOpenedDays: number | null;
}

export function listPantry(db: Db): PantryRow[] {
  return db
    .select({
      item: pantryItems,
      ingredientName: ingredients.name,
      category: ingredients.category,
      isStaple: ingredients.isStaple,
      shelfLifeOpenedDays: ingredients.shelfLifeOpenedDays,
    })
    .from(pantryItems)
    .innerJoin(ingredients, eq(pantryItems.ingredientId, ingredients.id))
    .orderBy(asc(ingredients.name))
    .all()
    .map(({ item, ...rest }) => ({ ...item, ...rest }));
}

export function getPantryItem(db: Db, id: string): PantryItem | undefined {
  return db.select().from(pantryItems).where(eq(pantryItems.id, id)).get();
}

export interface PantryItemInput {
  ingredientId: string;
  productId?: string | null;
  qty: number;
  unit: Unit;
  level?: 'ok' | 'low' | 'out' | null;
  expiresAt: string | null;
  openedAt: string | null;
  location: Storage;
}

export function addPantryItem(db: Db, input: PantryItemInput): PantryItem {
  return db
    .insert(pantryItems)
    .values({ id: newId(), ...input, productId: input.productId ?? null, level: input.level ?? null })
    .returning()
    .get();
}

export function updatePantryItem(db: Db, id: string, input: PantryItemInput): void {
  db.update(pantryItems)
    .set({
      ...input,
      productId: input.productId ?? null,
      level: input.level ?? null,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    })
    .where(eq(pantryItems.id, id))
    .run();
}

export function deletePantryItem(db: Db, id: string): void {
  db.delete(pantryItems).where(eq(pantryItems.id, id)).run();
}

export function patchPantryItem(
  db: Db,
  id: string,
  patch: Partial<Pick<PantryItem, 'qty' | 'level' | 'openedAt' | 'expiresAt' | 'location'>>,
): void {
  db.update(pantryItems).set(patch).where(eq(pantryItems.id, id)).run();
}
