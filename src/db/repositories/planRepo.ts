import { and, asc, desc, eq, gt } from 'drizzle-orm';

import type { PlanResult, PlanSummary } from '@/domain/planner/types';
import type { MealType } from '@/domain/types';
import type { Db } from '../client';
import { newId } from '../ids';
import { ingredients, mealPlans, plannedMeals, products, recipes, shoppingItems, type PlannedMealDetails } from '../schema';

export type MealPlan = typeof mealPlans.$inferSelect;
export type PlannedMeal = typeof plannedMeals.$inferSelect;

export interface PlannedMealRow extends PlannedMeal {
  recipeName: string;
  maxLeftoverDays?: number | null;
}

export interface ShoppingRow {
  id: string;
  ingredientId: string;
  ingredientName: string;
  category: string;
  productId: string | null;
  productName: string | null;
  packages: number;
  qty: number;
  unit: 'g' | 'ml' | 'db';
  costHuf: number | null;
  shopDate: string | null;
  isStaple: boolean;
  checked: boolean;
  pantryItemId: string | null;
}

export function getActivePlan(db: Db): MealPlan | undefined {
  return db.select().from(mealPlans).where(eq(mealPlans.status, 'active')).orderBy(desc(mealPlans.createdAt)).get();
}

export function getPlanSummary(plan: MealPlan): PlanSummary | null {
  return (plan.summaryJson as PlanSummary | null) ?? null;
}

export function listPlannedMeals(db: Db, planId: string): PlannedMealRow[] {
  return db
    .select({ meal: plannedMeals, recipeName: recipes.name })
    .from(plannedMeals)
    .innerJoin(recipes, eq(plannedMeals.recipeId, recipes.id))
    .where(eq(plannedMeals.planId, planId))
    .orderBy(asc(plannedMeals.date))
    .all()
    .map(({ meal, recipeName }) => ({ ...meal, recipeName }))
    .sort((a, b) => a.date.localeCompare(b.date) || MEAL_ORDER.indexOf(a.mealType) - MEAL_ORDER.indexOf(b.mealType));
}

export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export function getPlannedMeal(db: Db, id: string): PlannedMealRow | undefined {
  const row = db
    .select({ meal: plannedMeals, recipeName: recipes.name })
    .from(plannedMeals)
    .innerJoin(recipes, eq(plannedMeals.recipeId, recipes.id))
    .where(eq(plannedMeals.id, id))
    .get();
  return row ? { ...row.meal, recipeName: row.recipeName } : undefined;
}

export function listShopping(db: Db, planId: string): ShoppingRow[] {
  return db
    .select({
      item: shoppingItems,
      ingredientName: ingredients.name,
      category: ingredients.category,
      productName: products.name,
    })
    .from(shoppingItems)
    .innerJoin(ingredients, eq(shoppingItems.ingredientId, ingredients.id))
    .leftJoin(products, eq(shoppingItems.productId, products.id))
    .where(eq(shoppingItems.planId, planId))
    .all()
    .map(({ item, ingredientName, category, productName }) => ({
      id: item.id,
      ingredientId: item.ingredientId,
      ingredientName,
      category,
      productId: item.productId,
      productName,
      packages: item.packages,
      qty: item.qty,
      unit: item.unit,
      costHuf: item.costHuf,
      shopDate: item.shopDate,
      isStaple: item.isStaple,
      checked: item.checked,
      pantryItemId: item.pantryItemId,
    }));
}

/**
 * Stores a planner result as the new active plan. Meals listed in `keepMeals` (already cooked
 * or locked meals of the previous plan) are moved over unchanged.
 */
export function savePlan(
  db: Db,
  args: { startDate: string; days: number; result: PlanResult; keepMeals?: PlannedMeal[]; keepShopping?: boolean },
): string {
  const planId = newId();
  const { result } = args;
  db.transaction((tx) => {
    const previous = tx.select().from(mealPlans).where(eq(mealPlans.status, 'active')).all();
    for (const p of previous) {
      tx.update(mealPlans).set({ status: 'archived' }).where(eq(mealPlans.id, p.id)).run();
    }

    tx.insert(mealPlans)
      .values({ id: planId, startDate: args.startDate, days: args.days, status: 'active', score: result.score, summaryJson: result.summary })
      .run();

    for (const m of args.keepMeals ?? []) {
      tx.update(plannedMeals).set({ planId }).where(eq(plannedMeals.id, m.id)).run();
    }
    const keptBySlot = new Map((args.keepMeals ?? []).map((m) => [`${m.date}|${m.mealType}`, m]));

    const idByKey = new Map<string, string>();
    for (const m of result.meals) idByKey.set(m.key, keptBySlot.get(`${m.date}|${m.mealType}`)?.id ?? newId());
    const resolveLeftoverOf = (key: string | null) => {
      if (!key) return null;
      if (key.startsWith('ext:')) return key.slice(4);
      return idByKey.get(key) ?? null;
    };
    for (const m of result.meals) {
      const details: PlannedMealDetails = {
        ingredients: m.ingredients,
        kcalPerPortion: m.kcalPerPortion,
        costHuf: m.costHuf,
        activeMinutes: m.activeMinutes,
        makesLeftover: m.makesLeftover,
      };
      const kept = keptBySlot.get(`${m.date}|${m.mealType}`);
      if (kept) {
        // A fixed (locked) meal: refresh what the planner computed for it.
        if (kept.status === 'planned') {
          tx.update(plannedMeals).set({ details, cookServings: m.cookServings }).where(eq(plannedMeals.id, kept.id)).run();
        }
        continue;
      }
      tx.insert(plannedMeals)
        .values({
          id: idByKey.get(m.key)!,
          planId,
          date: m.date,
          mealType: m.mealType,
          recipeId: m.recipeId,
          servings: m.servings,
          cookServings: m.cookServings,
          isLeftoverOf: resolveLeftoverOf(m.leftoverOfKey),
          details,
        })
        .run();
    }

    for (const line of result.shopping) {
      tx.insert(shoppingItems)
        .values({
          id: newId(),
          planId,
          ingredientId: line.ingredientId,
          productId: line.productId,
          packages: line.packages,
          qty: line.qty,
          unit: line.unit,
          costHuf: line.costHuf,
          shopDate: line.shopDate,
          isStaple: line.isStaple,
        })
        .run();
    }
  });
  return planId;
}

export function updatePlannedMeal(
  db: Db,
  id: string,
  patch: Partial<Pick<PlannedMeal, 'status' | 'locked' | 'leftoverServings' | 'recipeId' | 'cookServings' | 'details'>>,
): void {
  db.update(plannedMeals).set(patch).where(eq(plannedMeals.id, id)).run();
}

/** Cooked meals that still have leftover portions (any plan). */
export function listMealsWithLeftovers(db: Db): PlannedMealRow[] {
  return db
    .select({ meal: plannedMeals, recipeName: recipes.name, maxLeftoverDays: recipes.maxLeftoverDays })
    .from(plannedMeals)
    .innerJoin(recipes, eq(plannedMeals.recipeId, recipes.id))
    .where(and(eq(plannedMeals.status, 'cooked'), gt(plannedMeals.leftoverServings, 0)))
    .all()
    .map(({ meal, recipeName, maxLeftoverDays }) => ({ ...meal, recipeName, maxLeftoverDays }));
}

export function updateShoppingItem(db: Db, id: string, patch: { checked: boolean; pantryItemId: string | null }): void {
  db.update(shoppingItems).set(patch).where(eq(shoppingItems.id, id)).run();
}

export function addShoppingItem(
  db: Db,
  input: { planId: string; ingredientId: string; qty: number; unit: 'g' | 'ml' | 'db'; costHuf: number | null; shopDate: string | null },
): void {
  db.insert(shoppingItems)
    .values({ id: newId(), ...input, productId: null, packages: 1, isStaple: false, checked: false, pantryItemId: null })
    .run();
}

export function deleteShoppingItem(db: Db, id: string): void {
  db.delete(shoppingItems).where(eq(shoppingItems.id, id)).run();
}
