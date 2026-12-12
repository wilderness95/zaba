import { and, asc, eq } from 'drizzle-orm';

import type { PlannerRecipe } from '@/domain/planner/types';
import type { MealType } from '@/domain/types';
import type { Db } from '../client';
import { newId, nowIso } from '../ids';
import { ingredients, plannedMeals, recipeIngredients, recipes, substitutionGroups } from '../schema';

export type Recipe = typeof recipes.$inferSelect;

export function listRecipesForPlanner(db: Db): PlannerRecipe[] {
  const rows = db.select().from(recipes).orderBy(asc(recipes.id)).all();
  const lines = db.select().from(recipeIngredients).orderBy(asc(recipeIngredients.recipeId), asc(recipeIngredients.position)).all();
  const byRecipe = new Map<string, typeof lines>();
  for (const l of lines) {
    const list = byRecipe.get(l.recipeId) ?? [];
    list.push(l);
    byRecipe.set(l.recipeId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    servings: r.servings,
    activeMinutes: r.activeMinutes,
    equipment: r.equipment,
    mealTypes: r.mealTypes as MealType[],
    dietFlags: r.dietFlags,
    leftoverFriendly: r.leftoverFriendly,
    maxLeftoverDays: r.maxLeftoverDays,
    lines: (byRecipe.get(r.id) ?? []).map((l) => ({
      ingredientId: l.ingredientId,
      groupId: l.substitutionGroupId,
      qty: l.qty,
      unit: l.unit,
      optional: l.optional,
    })),
  }));
}

export interface RecipeDetail extends Recipe {
  lines: {
    name: string;
    ingredientId: string | null;
    groupId: string | null;
    /** Members of the substitution group (empty for a single ingredient). */
    groupIngredientIds: string[];
    qty: number;
    unit: 'g' | 'ml' | 'db';
    optional: boolean;
  }[];
}

export function getRecipeDetail(db: Db, id: string): RecipeDetail | undefined {
  const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!recipe) return undefined;
  const lines = db
    .select({
      line: recipeIngredients,
      ingredientName: ingredients.name,
      groupName: substitutionGroups.name,
      groupIngredientIds: substitutionGroups.ingredientIds,
    })
    .from(recipeIngredients)
    .leftJoin(ingredients, eq(recipeIngredients.ingredientId, ingredients.id))
    .leftJoin(substitutionGroups, eq(recipeIngredients.substitutionGroupId, substitutionGroups.id))
    .where(eq(recipeIngredients.recipeId, id))
    .orderBy(asc(recipeIngredients.position))
    .all();
  return {
    ...recipe,
    lines: lines.map(({ line, ingredientName, groupName, groupIngredientIds }) => ({
      name: ingredientName ?? groupName ?? '?',
      ingredientId: line.ingredientId,
      groupId: line.substitutionGroupId,
      groupIngredientIds: groupIngredientIds ?? [],
      qty: line.qty,
      unit: line.unit,
      optional: line.optional,
    })),
  };
}

export function listRecipeNames(db: Db): Map<string, string> {
  return new Map(db.select({ id: recipes.id, name: recipes.name }).from(recipes).all().map((r) => [r.id, r.name]));
}

export interface RecipeInput {
  name: string;
  servings: number;
  activeMinutes: number;
  totalMinutes: number;
  mealTypes: MealType[];
  equipment: string[];
  dietFlags: string[];
  tags: string[];
  steps: string[];
  leftoverFriendly: boolean;
  maxLeftoverDays: number | null;
  lines: { ingredientId: string; qty: number; unit: 'g' | 'ml' | 'db'; optional: boolean }[];
}

/** Creates (id omitted) or updates a user recipe with its ingredient list. Returns the id. */
export function saveUserRecipe(db: Db, input: RecipeInput, id?: string): string {
  const recipeId = id ?? `user-${newId().slice(0, 8)}`;
  const { lines, ...fields } = input;
  db.transaction((tx) => {
    if (id) {
      tx.update(recipes)
        .set({ ...fields, source: 'user', updatedAt: nowIso() })
        .where(eq(recipes.id, id))
        .run();
      tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)).run();
    } else {
      tx.insert(recipes).values({ id: recipeId, ...fields, source: 'user' }).run();
    }
    lines.forEach((l, position) =>
      tx
        .insert(recipeIngredients)
        .values({ recipeId, position, ingredientId: l.ingredientId, substitutionGroupId: null, qty: l.qty, unit: l.unit, optional: l.optional })
        .run(),
    );
  });
  return recipeId;
}

/** Whether a recipe appears in any plan (then it cannot be deleted, only excluded). */
export function isRecipeUsed(db: Db, id: string): boolean {
  return Boolean(db.select({ id: plannedMeals.id }).from(plannedMeals).where(eq(plannedMeals.recipeId, id)).get());
}

export function deleteUserRecipe(db: Db, id: string): void {
  db.transaction((tx) => {
    tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)).run();
    tx.delete(recipes).where(and(eq(recipes.id, id), eq(recipes.source, 'user'))).run();
  });
}
