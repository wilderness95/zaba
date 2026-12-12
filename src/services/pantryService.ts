import { eq } from 'drizzle-orm';

import type { Db } from '@/db/client';
import { newId } from '@/db/ids';
import { listPantry, type PantryItemInput } from '@/db/repositories/pantryRepo';
import { ingredients, pantryItems } from '@/db/schema';
import { addDays } from '@/domain/dates';
import { effectiveExpiry } from '@/domain/expiry';
import type { Unit } from '@/domain/types';
import { convertQty } from '@/domain/units';
import { isRescue, logFood } from './foodLog';

const EPS = 1e-6;

/**
 * Removes used ingredients from the pantry, soonest-expiring items first. Expired and
 * level-tracked items (spices) are not reduced. Missing amounts are ignored. Partially used
 * items get opened.
 */
export function deductFromPantry(db: Db, used: { ingredientId: string; qty: number; unit: Unit }[], today: string): void {
  const pantry = listPantry(db);
  db.transaction((tx) => {
    for (const u of used) {
      const ing = tx.select().from(ingredients).where(eq(ingredients.id, u.ingredientId)).get();
      if (!ing) continue;
      // Expired items are never planned with, so they are not used up either (FEFO among the rest).
      const items = pantry
        .map((p) => ({ p, exp: effectiveExpiry(p, p.shelfLifeOpenedDays) ?? '9999-12-31' }))
        .filter(({ p, exp }) => p.ingredientId === u.ingredientId && !p.level && p.qty > EPS && exp >= today)
        .sort((a, b) => a.exp.localeCompare(b.exp))
        .map(({ p }) => p);
      let remaining = convertQty(u.qty, u.unit, ing.defaultUnit, ing) ?? u.qty;
      // Pieces (eggs, onions) are used whole: 1,25 eggs means 2 eggs gone, not a "opened" egg.
      const pieces = ing.defaultUnit === 'db';
      if (pieces) remaining = Math.ceil(remaining - 0.05);
      for (const item of items) {
        if (remaining <= EPS) break;
        // Quantity of this item expressed in the ingredient's default unit.
        const itemQty = convertQty(item.qty, item.unit, ing.defaultUnit, ing);
        if (itemQty === null) continue;
        const take = Math.min(itemQty, remaining);
        remaining -= take;
        logFood(tx, {
          kind: 'used',
          ingredientId: u.ingredientId,
          qty: take,
          unit: ing.defaultUnit,
          date: today,
          rescued: isRescue(effectiveExpiry(item, item.shelfLifeOpenedDays), today),
        });
        const left = itemQty - take;
        if (left <= EPS) {
          tx.delete(pantryItems).where(eq(pantryItems.id, item.id)).run();
        } else {
          const leftInItemUnit = convertQty(left, ing.defaultUnit, item.unit, ing) ?? left;
          tx.update(pantryItems)
            .set({ qty: Math.round(leftInItemUnit * 100) / 100, openedAt: pieces ? item.openedAt : (item.openedAt ?? today) })
            .where(eq(pantryItems.id, item.id))
            .run();
        }
      }
    }
  });
}

/** Pantry item for something just bought: expiry from the ingredient's shelf life, its usual storage. */
export function freshPantryInput(
  ing: { id: string; shelfLifeDays: number | null; storage: PantryItemInput['location'] },
  qty: number,
  unit: Unit,
  today: string,
  productId: string | null = null,
): PantryItemInput {
  return {
    ingredientId: ing.id,
    productId,
    qty,
    unit,
    expiresAt: ing.shelfLifeDays && ing.shelfLifeDays < 3650 ? addDays(today, ing.shelfLifeDays) : null,
    openedAt: null,
    location: ing.storage,
  };
}

export function addFreshItems(db: Db, rows: { ingredientId: string; qty: number; unit: Unit }[], today: string): number {
  let count = 0;
  db.transaction((tx) => {
    for (const r of rows) {
      const ing = tx.select().from(ingredients).where(eq(ingredients.id, r.ingredientId)).get();
      if (!ing || !(r.qty > 0)) continue;
      const input = freshPantryInput(ing, r.qty, r.unit, today);
      tx.insert(pantryItems).values({ id: newId(), ...input, level: null }).run();
      count++;
    }
  });
  return count;
}
