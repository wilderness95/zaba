import type { Db } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { listPantry } from '@/db/repositories/pantryRepo';
import { listMealsWithLeftovers } from '@/db/repositories/planRepo';
import { listProducts } from '@/db/repositories/productRepo';
import { listRecipesForPlanner } from '@/db/repositories/recipeRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { substitutionGroups } from '@/db/schema';
import { addDays } from '@/domain/dates';
import { effectiveExpiry } from '@/domain/expiry';
import type { FixedMeal, PlanInput, PreparedDish } from '@/domain/planner/types';

/** Leftover dishes in the fridge: cooked meals with portions left, not yet too old. */
export function loadDishes(db: Db, today: string): PreparedDish[] {
  return listMealsWithLeftovers(db)
    .map((m) => ({
      sourceId: m.id,
      recipeId: m.recipeId,
      servings: m.leftoverServings,
      expiresOn: addDays(m.date, Math.min(m.maxLeftoverDays ?? 1, 3)),
      kcalPerPortion: m.details?.kcalPerPortion ?? null,
      costPerPortion: m.details && m.cookServings > 0 ? m.details.costHuf / m.cookServings : 0,
    }))
    .filter((d) => d.expiresOn >= today);
}

/** Collects everything the planner needs from the database. */
export function loadPlannerInput(db: Db, startDate: string, days: number, fixedMeals: FixedMeal[] = []): PlanInput {
  const settings = getSettings(db);
  return {
    startDate,
    days,
    settings,
    ingredients: listIngredients(db).map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      defaultUnit: i.defaultUnit,
      unitWeightG: i.unitWeightG,
      density: i.density,
      shelfLifeDays: i.shelfLifeDays,
      shelfLifeOpenedDays: i.shelfLifeOpenedDays,
      isStaple: i.isStaple,
      typicalPackageQty: i.typicalPackageQty,
      kcalPer100: i.kcalPer100,
      avgPriceHufPerUnit: i.avgPriceHufPerUnit,
    })),
    recipes: listRecipesForPlanner(db),
    groups: db
      .select()
      .from(substitutionGroups)
      .all()
      .map((g) => ({ id: g.id, ingredientIds: g.ingredientIds })),
    products: listProducts(db).map((p) => ({
      id: p.id,
      ingredientId: p.ingredientId,
      packageQty: p.packageQty,
      unit: p.unit,
      priceHuf: p.priceHuf,
      favorite: p.favorite,
    })),
    pantry: listPantry(db).map((p) => ({
      ingredientId: p.ingredientId,
      qty: p.qty,
      unit: p.unit,
      expiresOn: effectiveExpiry(p, p.shelfLifeOpenedDays),
      opened: p.openedAt !== null,
      level: p.level,
    })),
    fixedMeals,
    dishes: loadDishes(db, startDate),
  };
}
