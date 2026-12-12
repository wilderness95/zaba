import type { Db } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { listPantry } from '@/db/repositories/pantryRepo';
import { listProducts } from '@/db/repositories/productRepo';
import { listRecipesForPlanner } from '@/db/repositories/recipeRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { substitutionGroups } from '@/db/schema';
import { effectiveExpiry } from '@/domain/expiry';
import type { FixedMeal, PlanInput } from '@/domain/planner/types';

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
  };
}
