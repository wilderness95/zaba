import type { Db } from '@/db/client';
import { getIngredient } from '@/db/repositories/ingredientRepo';
import { addPantryItem, deletePantryItem, getPantryItem } from '@/db/repositories/pantryRepo';
import {
  addShoppingItem,
  deleteShoppingItem,
  getActivePlan,
  getPlannedMeal,
  listPlannedMeals,
  savePlan,
  updatePlannedMeal,
  updateShoppingItem,
  type PlannedMealRow,
  type ShoppingRow,
} from '@/db/repositories/planRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { recipes, substitutionGroups } from '@/db/schema';
import { listRecipesForPlanner } from '@/db/repositories/recipeRepo';
import { addDays, diffDays, todayIso } from '@/domain/dates';
import { buildContext } from '@/domain/planner/context';
import { RuleBasedPlanner } from '@/domain/planner/RuleBasedPlanner';
import type { MealPlanner, PlannerRecipe } from '@/domain/planner/types';
import type { MealType } from '@/domain/types';
import { loadPlannerInput } from './plannerInput';
import { deductFromPantry, freshPantryInput } from './pantryService';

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

/** Meals a planned meal can trade places with: upcoming, cooked from scratch, and fitting each other's meal type. */
export function moveTargets(db: Db, mealId: string): PlannedMealRow[] {
  const meal = getPlannedMeal(db, mealId);
  const plan = getActivePlan(db);
  if (!meal || !plan) return [];
  const recipes = new Map(listRecipesForPlanner(db).map((r) => [r.id, r]));
  const fits = (recipeId: string, mealType: MealType) => recipes.get(recipeId)?.mealTypes.includes(mealType) ?? false;
  const today = todayIso();
  return listPlannedMeals(db, plan.id).filter(
    (m) =>
      m.id !== meal.id &&
      m.status === 'planned' &&
      !m.isLeftoverOf &&
      m.date >= today &&
      fits(meal.recipeId, m.mealType) &&
      fits(m.recipeId, meal.mealType),
  );
}

/**
 * Swaps two meals (e.g. "today's dinner on Thursday instead"). Both get locked so they stay put,
 * then the rest is replanned: leftovers and the shopping list follow the new order.
 */
export function moveMeal(db: Db, mealId: string, targetId: string): void {
  const a = getPlannedMeal(db, mealId);
  const b = getPlannedMeal(db, targetId);
  if (!a || !b) return;
  updatePlannedMeal(db, a.id, { recipeId: b.recipeId, cookServings: b.cookServings || b.servings, locked: true });
  updatePlannedMeal(db, b.id, { recipeId: a.recipeId, cookServings: a.cookServings || a.servings, locked: true });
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

type Ctx = ReturnType<typeof buildContext>;

/** What is at home: non-expired pantry items that are not marked as run out. */
function homeIngredients(input: ReturnType<typeof loadPlannerInput>, date: string): Set<string> {
  return new Set(
    input.pantry.filter((p) => p.level !== 'out' && (p.expiresOn === null || p.expiresOn >= date)).map((p) => p.ingredientId),
  );
}

/**
 * Share of required lines available at home, and the names of the missing ones. Staples (salt,
 * oil, flour, spices) are left out: most homes have them, and they would make every recipe look
 * half-missing.
 */
function coverageOf(r: PlannerRecipe, ctx: Ctx, home: Set<string>, groupNames: Map<string, string>) {
  const required = r.lines.filter((l) => !l.optional && !(l.ingredientId && ctx.ingredientById.get(l.ingredientId)?.isStaple));
  const missing: string[] = [];
  for (const l of required) {
    const ids = l.groupId ? (ctx.groupById.get(l.groupId) ?? []) : [l.ingredientId!];
    if (!ids.some((id) => home.has(id))) {
      missing.push(l.ingredientId ? (ctx.ingredientById.get(l.ingredientId)?.name ?? l.ingredientId) : (groupNames.get(l.groupId!) ?? l.groupId!));
    }
  }
  return { coverage: required.length ? (required.length - missing.length) / required.length : 1, missing };
}

const groupNameMap = (db: Db) => new Map(db.select().from(substitutionGroups).all().map((g) => [g.id, g.name.toLowerCase()]));

/** Alternative recipes for a meal, the ones that use more of the pantry first. */
export function swapCandidates(db: Db, mealId: string): SwapCandidate[] {
  const meal = getPlannedMeal(db, mealId);
  if (!meal) return [];
  const input = loadPlannerInput(db, meal.date, 1);
  const ctx = buildContext({ ...input, settings: { ...input.settings, mealTypes: [meal.mealType] } });
  const home = homeIngredients(input, meal.date);
  const groupNames = groupNameMap(db);
  return (ctx.candidatesByMealType.get(meal.mealType) ?? [])
    .filter((r) => r.id !== meal.recipeId)
    .map((r) => ({ recipeId: r.id, name: r.name, activeMinutes: r.activeMinutes, ...coverageOf(r, ctx, home, groupNames) }))
    .sort((a, b) => b.coverage - a.coverage || a.activeMinutes - b.activeMinutes);
}

export interface RecipeCard extends SwapCandidate {
  mealTypes: MealType[];
  vegetarian: boolean;
  totalMinutes: number;
  tags: string[];
  /** False when the settings rule it out (equipment, diet, excluded ingredient, cooking time). */
  fitsSettings: boolean;
  pref: 'favorite' | 'disliked' | null;
}

const rank = (r: RecipeCard) => (r.pref === 'disliked' ? 3 : !r.fitsSettings ? 2 : r.pref === 'favorite' ? 0 : 1);

/** All recipes for browsing, with how much of each is at home. */
export function browseRecipes(db: Db): RecipeCard[] {
  const today = todayIso();
  const input = loadPlannerInput(db, today, 1);
  const allMeals: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  const ctx = buildContext({ ...input, settings: { ...input.settings, mealTypes: allMeals } });
  const allowed = new Set(allMeals.flatMap((m) => (ctx.candidatesByMealType.get(m) ?? []).map((r) => r.id)));
  const home = homeIngredients(input, today);
  const groupNames = groupNameMap(db);
  const extra = new Map(db.select({ id: recipes.id, tags: recipes.tags, totalMinutes: recipes.totalMinutes }).from(recipes).all().map((r) => [r.id, r]));
  return input.recipes
    .map((r) => ({
      recipeId: r.id,
      name: r.name,
      activeMinutes: r.activeMinutes,
      totalMinutes: extra.get(r.id)?.totalMinutes ?? r.activeMinutes,
      tags: extra.get(r.id)?.tags ?? [],
      mealTypes: r.mealTypes,
      vegetarian: r.dietFlags.includes('vegetarian'),
      fitsSettings: allowed.has(r.id) || input.settings.dislikedRecipes.includes(r.id),
      pref: input.settings.favoriteRecipes.includes(r.id) ? ('favorite' as const) : input.settings.dislikedRecipes.includes(r.id) ? ('disliked' as const) : null,
      ...coverageOf(r, ctx, home, groupNames),
    }))
    .sort((a, b) => rank(a) - rank(b) || b.coverage - a.coverage || a.name.localeCompare(b.name, 'hu'));
}

/** Upcoming meals of the active plan a recipe can be put into ("Betervezem"). */
export function plannableSlots(db: Db, recipeId: string): PlannedMealRow[] {
  const plan = getActivePlan(db);
  if (!plan) return [];
  const recipe = listRecipesForPlanner(db).find((r) => r.id === recipeId);
  const today = todayIso();
  return listPlannedMeals(db, plan.id).filter(
    (m) => m.status === 'planned' && m.date >= today && !m.isLeftoverOf && m.recipeId !== recipeId && (!recipe || recipe.mealTypes.includes(m.mealType)),
  );
}

/** Ticking a shopping line puts it into the pantry; unticking removes that pantry item again. */
export function toggleShoppingItem(db: Db, item: ShoppingRow, checked: boolean): void {
  if (checked && !item.checked) {
    const ing = getIngredient(db, item.ingredientId);
    const today = todayIso();
    if (!ing) return;
    const pantry = addPantryItem(db, freshPantryInput(ing, item.qty, item.unit, today, item.productId));
    updateShoppingItem(db, item.id, { checked: true, pantryItemId: pantry.id });
  } else if (!checked && item.checked) {
    if (item.pantryItemId && getPantryItem(db, item.pantryItemId)) deletePantryItem(db, item.pantryItemId);
    updateShoppingItem(db, item.id, { checked: false, pantryItemId: null });
  }
}

/** "Van itthon": drops a staple from the list and records it as available in the pantry. */
export function markStapleAtHome(db: Db, item: ShoppingRow): void {
  const ing = getIngredient(db, item.ingredientId);
  if (!ing) return;
  addPantryItem(db, { ...freshPantryInput(ing, item.qty, item.unit, todayIso()), level: 'ok' });
  deleteShoppingItem(db, item.id);
}

/** Adds an extra item to the active plan's shopping list, priced from the ingredient's average price. */
export function addExtraShoppingItem(db: Db, ingredientId: string, qty: number): boolean {
  const plan = getActivePlan(db);
  const ing = getIngredient(db, ingredientId);
  if (!plan || !ing || !(qty > 0)) return false;
  addShoppingItem(db, {
    planId: plan.id,
    ingredientId,
    qty,
    unit: ing.defaultUnit,
    costHuf: ing.avgPriceHufPerUnit != null ? Math.round(ing.avgPriceHufPerUnit * qty) : null,
    shopDate: todayIso() > plan.startDate ? todayIso() : plan.startDate,
  });
  return true;
}
