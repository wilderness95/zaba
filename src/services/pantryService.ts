import { eq } from 'drizzle-orm';

import type { Db } from '@/db/client';
import { newId } from '@/db/ids';
import { listPantry, type PantryItemInput } from '@/db/repositories/pantryRepo';
import { ingredients, pantryItems } from '@/db/schema';
import { addDays } from '@/domain/dates';
import { effectiveExpiry } from '@/domain/expiry';
import type { Unit } from '@/domain/types';
import { convertQty } from '@/domain/units';

const EPS = 1e-6;

/**
 * Removes used ingredients from the pantry, soonest-expiring items first. Level-tracked items
 * (spices) are not reduced. Missing amounts are ignored. Partially used items get opened.
 */
export function deductFromPantry(db: Db, used: { ingredientId: string; qty: number; unit: Unit }[], today: string): void {
  const pantry = listPantry(db);
  db.transaction((tx) => {
    for (const u of used) {
      const ing = tx.select().from(ingredients).where(eq(ingredients.id, u.ingredientId)).get();
      if (!ing) continue;
      const items = pantry
        .filter((p) => p.ingredientId === u.ingredientId && !p.level && p.qty > EPS)
        .sort((a, b) =>
          (effectiveExpiry(a, a.shelfLifeOpenedDays) ?? '9999').localeCompare(effectiveExpiry(b, b.shelfLifeOpenedDays) ?? '9999'),
        );
      let remaining = convertQty(u.qty, u.unit, ing.defaultUnit, ing) ?? u.qty;
      for (const item of items) {
        if (remaining <= EPS) break;
        // Quantity of this item expressed in the ingredient's default unit.
        const itemQty = convertQty(item.qty, item.unit, ing.defaultUnit, ing);
        if (itemQty === null) continue;
        const take = Math.min(itemQty, remaining);
        remaining -= take;
        const left = itemQty - take;
        if (left <= EPS) {
          tx.delete(pantryItems).where(eq(pantryItems.id, item.id)).run();
        } else {
          const leftInItemUnit = convertQty(left, ing.defaultUnit, item.unit, ing) ?? left;
          tx.update(pantryItems)
            .set({ qty: Math.round(leftInItemUnit * 100) / 100, openedAt: item.openedAt ?? today })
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
