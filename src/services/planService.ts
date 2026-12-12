import type { Db } from '@/db/client';
import { getIngredient } from '@/db/repositories/ingredientRepo';
import { addPantryItem, deletePantryItem, getPantryItem } from '@/db/repositories/pantryRepo';
import { savePlan, updateShoppingItem, type ShoppingRow } from '@/db/repositories/planRepo';
import { addDays, todayIso } from '@/domain/dates';
import { RuleBasedPlanner } from '@/domain/planner/RuleBasedPlanner';
import type { MealPlanner } from '@/domain/planner/types';
import { loadPlannerInput } from './plannerInput';

/** The planner implementation in use (an AI planner can be swapped in here later). */
export const planner: MealPlanner = new RuleBasedPlanner();

export function generatePlan(db: Db, startDate: string, days: number): string {
  const input = loadPlannerInput(db, startDate, days);
  const result = planner.plan(input);
  return savePlan(db, { startDate, days, result });
}

/** Ticking a shopping line puts it into the pantry; unticking removes that pantry item again. */
export function toggleShoppingItem(db: Db, item: ShoppingRow, checked: boolean): void {
  if (checked && !item.checked) {
    const ing = getIngredient(db, item.ingredientId);
    const today = todayIso();
    const pantry = addPantryItem(db, {
      ingredientId: item.ingredientId,
      productId: item.productId,
      qty: item.qty,
      unit: item.unit,
      expiresAt: ing?.shelfLifeDays && ing.shelfLifeDays < 3650 ? addDays(today, ing.shelfLifeDays) : null,
      openedAt: null,
      location: ing?.storage ?? 'fridge',
    });
    updateShoppingItem(db, item.id, { checked: true, pantryItemId: pantry.id });
  } else if (!checked && item.checked) {
    if (item.pantryItemId && getPantryItem(db, item.pantryItemId)) deletePantryItem(db, item.pantryItemId);
    updateShoppingItem(db, item.id, { checked: false, pantryItemId: null });
  }
}
