import type { MealType, Storage, Unit } from '@/domain/types';

/** Seed JSON shapes (snake_case, as described in docs/seed-prompt.md). */
export interface SeedIngredient {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  default_unit: Unit;
  unit_weight_g: number | null;
  density: number | null;
  shelf_life_days: number | null;
  shelf_life_opened_days: number | null;
  storage: Storage;
  is_staple: boolean;
  typical_package_qty: number | null;
  kcal_per_100: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  avg_price_huf_per_unit: number | null;
}

export interface SeedSubstitutionGroup {
  id: string;
  name: string;
  ingredient_ids: string[];
}

export interface SeedRecipeIngredient {
  ingredient_id?: string;
  substitution_group?: string;
  qty: number;
  unit: Unit;
  optional?: boolean;
}

export interface SeedRecipe {
  id: string;
  name: string;
  servings: number;
  active_minutes: number;
  total_minutes: number;
  equipment: string[];
  meal_types: MealType[];
  tags: string[];
  diet_flags: string[];
  leftover_friendly: boolean;
  max_leftover_days: number | null;
  steps: string[];
  ingredients: SeedRecipeIngredient[];
}

export interface SeedProduct {
  id: string;
  ingredient_id: string;
  name: string;
  package_qty: number;
  unit: Unit;
  price_huf: number | null;
  kcal_per_100: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  barcode: string | null;
  favorite: boolean;
}

export interface SeedData {
  ingredients: SeedIngredient[];
  substitutionGroups: SeedSubstitutionGroup[];
  recipes: SeedRecipe[];
  products: SeedProduct[];
}
