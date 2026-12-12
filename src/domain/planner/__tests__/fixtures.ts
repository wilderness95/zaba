import { seedData } from '@/seed/data';
import { DEFAULT_SETTINGS } from '../../settings';
import type { Settings } from '../../types';
import type { PlanInput, PlannerPantryLot } from '../types';

/** Planner input built from the real seed data. */
export function seedInput(overrides: { settings?: Partial<Settings>; pantry?: PlannerPantryLot[]; days?: number } = {}): PlanInput {
  return {
    startDate: '2026-12-14',
    days: overrides.days ?? 7,
    settings: { ...DEFAULT_SETTINGS, ...overrides.settings },
    ingredients: seedData.ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      defaultUnit: i.default_unit,
      unitWeightG: i.unit_weight_g,
      density: i.density,
      shelfLifeDays: i.shelf_life_days,
      shelfLifeOpenedDays: i.shelf_life_opened_days,
      isStaple: i.is_staple,
      typicalPackageQty: i.typical_package_qty,
      kcalPer100: i.kcal_per_100,
      avgPriceHufPerUnit: i.avg_price_huf_per_unit,
    })),
    recipes: seedData.recipes.map((r) => ({
      id: r.id,
      name: r.name,
      servings: r.servings,
      activeMinutes: r.active_minutes,
      equipment: r.equipment,
      mealTypes: r.meal_types,
      dietFlags: r.diet_flags,
      leftoverFriendly: r.leftover_friendly,
      maxLeftoverDays: r.max_leftover_days,
      lines: r.ingredients.map((l) => ({
        ingredientId: l.ingredient_id ?? null,
        groupId: l.substitution_group ?? null,
        qty: l.qty,
        unit: l.unit,
        optional: l.optional ?? false,
      })),
    })),
    groups: seedData.substitutionGroups.map((g) => ({ id: g.id, ingredientIds: g.ingredient_ids })),
    products: seedData.products.map((p) => ({
      id: p.id,
      ingredientId: p.ingredient_id,
      packageQty: p.package_qty,
      unit: p.unit,
      priceHuf: p.price_huf,
      favorite: p.favorite,
    })),
    pantry: overrides.pantry ?? [],
    timeBudgetMs: 300,
  };
}

export const lot = (ingredientId: string, qty: number, unit: PlannerPantryLot['unit'], expiresOn: string | null = null): PlannerPantryLot => ({
  ingredientId,
  qty,
  unit,
  expiresOn,
  opened: false,
  level: null,
});
