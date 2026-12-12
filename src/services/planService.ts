import type { Db } from '@/db/client';
import { getIngredient } from '@/db/repositories/ingredientRepo';
import { addPantryItem, deletePantryItem, getPantryItem } from '@/db/repositories/pantryRepo';
import {
  getActivePlan,
  getPlannedMeal,
  listPlannedMeals,
  savePlan,
  updatePlannedMeal,
  updateShoppingItem,
  type ShoppingRow,
} from '@/db/repositories/planRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { substitutionGroups } from '@/db/schema';
import { addDays, diffDays, todayIso } from '@/domain/dates';
import { buildContext } from '@/domain/planner/context';
import { RuleBasedPlanner } from '@/domain/planner/RuleBasedPlanner';
import type { MealPlanner } from '@/domain/planner/types';
import { loadPlannerInput } from './plannerInput';
import { deductFromPantry } from './pantryService';

/** The planner implementation in use (an AI planner can be swapped in here later). */
export const planner: MealPlanner = new RuleBasedPlanner();

export function generatePlan(db: Db, startDate: string, days: number): string {
  const input = loadPlannerInput(db, startDate, days);
  const result = planner.plan(input);
  return savePlan(db, { startDate, days, result });
}

/**
 * Re-plans from today to the end of the active plan. Cooked and skipped meals stay as they are,
 * locked meals keep their recipe; everything else is planned again from the current pantry.
 */
export function replanFromToday(db: Db): string | null {
  const plan = getActivePlan(db);
  if (!plan) return null;
  const today = todayIso();
  const endDate = addDays(plan.startDate, plan.days - 1);
  let days = diffDays(today, endDate) + 1;
  if (days < 1) days = getSettings(db).defaultPlanDays;

  const meals = listPlannedMeals(db, plan.id);
  const kept = meals.filter((m) => m.status !== 'planned' || (m.locked && m.date >= today));
  const inRange = (date: string) => date >= today && diffDays(today, date) < days;
  const blockedSlots = kept
    .filter((m) => inRange(m.date) && (m.status !== 'planned' || m.isLeftoverOf))
    .map((m) => ({ date: m.date, mealType: m.mealType }));
  const fixedMeals = kept
    .filter((m) => inRange(m.date) && m.status === 'planned' && !m.isLeftoverOf)
    .map((m) => ({ date: m.date, mealType: m.mealType, recipeId: m.recipeId, cookServings: m.cookServings || m.servings }));

  const input = loadPlannerInput(db, today, days, fixedMeals);
  input.blockedSlots = blockedSlots;
  const result = planner.plan(input);
  return savePlan(db, { startDate: today, days, result, keepMeals: kept });
}

/** "Megfőztem" / "Megettük": updates the pantry and leftover bookkeeping. */
export function cookMeal(db: Db, mealId: string): void {
  const meal = getPlannedMeal(db, mealId);
  if (!meal || meal.status === 'cooked') return;
  if (meal.isLeftoverOf) {
    const source = getPlannedMeal(db, meal.isLeftoverOf);
    if (source) {
      updatePlannedMeal(db, source.id, { leftoverServings: Math.max(0, source.leftoverServings - meal.servings) });
    }
    updatePlannedMeal(db, meal.id, { status: 'cooked' });
    return;
  }
  deductFromPantry(db, meal.details?.ingredients ?? [], todayIso());
  updatePlannedMeal(db, meal.id, {
    status: 'cooked',
    leftoverServings: meal.details?.makesLeftover ? Math.max(0, meal.cookServings - meal.servings) : 0,
  });
}

/** "Maradt belőle X adag": records leftovers and re-plans so they get eaten. */
export function reportLeftover(db: Db, mealId: string, servings: number): void {
  updatePlannedMeal(db, mealId, { leftoverServings: Math.max(0, servings) });
  replanFromToday(db);
}

export function skipMeal(db: Db, mealId: string): void {
  updatePlannedMeal(db, mealId, { status: 'skipped' });
  replanFromToday(db);
}

export function unskipMeal(db: Db, mealId: string): void {
  updatePlannedMeal(db, mealId, { status: 'planned', locked: true });
  replanFromToday(db);
}

export function setLocked(db: Db, mealId: string, locked: boolean): void {
  updatePlannedMeal(db, mealId, { locked });
}

/** "Csere": puts another recipe into the slot (locked) and re-plans the rest. */
export function swapMeal(db: Db, mealId: string, recipeId: string): void {
  const meal = getPlannedMeal(db, mealId);
  if (!meal) return;
  updatePlannedMeal(db, mealId, { recipeId, locked: true, cookServings: meal.servings });
  replanFromToday(db);
}

export interface SwapCandidate {
  recipeId: string;
  name: string;
  activeMinutes: number;
  /** Share of required ingredients available at home (0..1). */
  coverage: number;
  missing: string[];
}

/** Alternative recipes for a meal, the ones that use more of the pantry first. */
export function swapCandidates(db: Db, mealId: string): SwapCandidate[] {
  const meal = getPlannedMeal(db, mealId);
  if (!meal) return [];
  const input = loadPlannerInput(db, meal.date, 1);
  const ctx = buildContext({ ...input, settings: { ...input.settings, mealTypes: [meal.mealType] } });
  const inPantry = new Set(input.pantry.filter((p) => p.level !== 'out').map((p) => p.ingredientId));
  const groupNames = new Map(db.select().from(substitutionGroups).all().map((g) => [g.id, g.name.toLowerCase()]));
  return (ctx.candidatesByMealType.get(meal.mealType) ?? [])
    .filter((r) => r.id !== meal.recipeId)
    .map((r) => {
      const required = r.lines.filter((l) => !l.optional);
      const missing: string[] = [];
      for (const l of required) {
        const ids = l.groupId ? (ctx.groupById.get(l.groupId) ?? []) : [l.ingredientId!];
        if (!ids.some((id) => inPantry.has(id))) {
          missing.push(
            l.ingredientId ? (ctx.ingredientById.get(l.ingredientId)?.name ?? l.ingredientId) : (groupNames.get(l.groupId!) ?? l.groupId!),
          );
        }
      }
      return {
        recipeId: r.id,
        name: r.name,
        activeMinutes: r.activeMinutes,
        coverage: required.length ? (required.length - missing.length) / required.length : 1,
        missing,
      };
    })
    .sort((a, b) => b.coverage - a.coverage || a.activeMinutes - b.activeMinutes);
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
