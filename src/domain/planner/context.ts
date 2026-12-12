import { addDays, diffDays } from '../dates';
import { portionsPerMeal } from '../portions';
import type { MealType } from '../types';
import { convertQty } from '../units';
import type {
  FixedMeal,
  PlanInput,
  PlannerIngredient,
  PlannerProduct,
  PlannerRecipe,
  PlannerWeights,
} from './types';

export const DEFAULT_WEIGHTS: PlannerWeights = {
  waste: 8,
  purchase: 1,
  purchaseItem: 150,
  urgencyBonus: 0.5,
  budget: 2,
  kcal: 2,
  repeatSameDay: 8000,
  repeatConsecutive: 2500,
  repeatExtra: 2500,
  skip: 20000,
  favorite: 2500,
  risk: 0.5,
};

/** Share of the daily energy intake per meal type (used to scale the kcal target). */
export const MEAL_KCAL_SHARE: Record<MealType, number> = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.3,
  snack: 0.1,
};

const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const EPS = 1e-6;

export interface Slot {
  index: number;
  day: number;
  date: string;
  mealType: MealType;
}

export interface PackageOption {
  productId: string | null;
  /** Package size in the ingredient's default unit (null = bought loose, exact amount). */
  size: number | null;
  /** Price of one package (or per default unit when loose). */
  price: number;
}

export interface PlannerContext {
  input: PlanInput;
  weights: PlannerWeights;
  days: number;
  portions: number;
  slots: Slot[];
  ingredientById: Map<string, PlannerIngredient>;
  recipeById: Map<string, PlannerRecipe>;
  groupById: Map<string, string[]>;
  excluded: Set<string>;
  favorites: Set<string>;
  /** Day index of the mid-period shopping trip, or null. */
  midShopDay: number | null;
  fixedBySlot: Map<number, FixedMeal>;
  blockedSlots: Set<number>;
  /** Recipes allowed by meal type, equipment, diet and exclusions, per meal type. */
  candidatesByMealType: Map<MealType, PlannerRecipe[]>;
  priceOf(ingredientId: string): number;
  packageFor(ingredientId: string, need: number): PackageOption;
  toDefaultUnit(ingredientId: string, qty: number, unit: PlannerIngredient['defaultUnit']): number | null;
  gramsOf(ingredientId: string, qty: number): number | null;
}

export function buildContext(input: PlanInput): PlannerContext {
  const weights = { ...DEFAULT_WEIGHTS, ...input.weights };
  const settings = input.settings;
  const ingredientById = new Map(input.ingredients.map((i) => [i.id, i]));
  const recipeById = new Map(input.recipes.map((r) => [r.id, r]));
  const groupById = new Map(input.groups.map((g) => [g.id, g.ingredientIds]));
  const excluded = new Set(settings.excludedIngredients);

  const productsByIngredient = new Map<string, PlannerProduct[]>();
  for (const p of input.products) {
    const list = productsByIngredient.get(p.ingredientId) ?? [];
    list.push(p);
    productsByIngredient.set(p.ingredientId, list);
  }

  const toDefaultUnit = (ingredientId: string, qty: number, unit: PlannerIngredient['defaultUnit']) => {
    const ing = ingredientById.get(ingredientId);
    if (!ing) return null;
    return convertQty(qty, unit, ing.defaultUnit, ing);
  };

  const gramsOf = (ingredientId: string, qty: number) => {
    const ing = ingredientById.get(ingredientId);
    if (!ing) return null;
    if (ing.defaultUnit === 'ml' && !ing.density) return qty; // water-like fallback
    return convertQty(qty, ing.defaultUnit, 'g', ing);
  };

  /** Converted favorite/known products of an ingredient: size in the default unit. */
  const productOptions = (ingredientId: string) =>
    (productsByIngredient.get(ingredientId) ?? [])
      .map((p) => ({ p, size: toDefaultUnit(ingredientId, p.packageQty, p.unit) }))
      .filter((o): o is { p: PlannerProduct; size: number } => o.size !== null && o.size > 0)
      .sort((a, b) => Number(b.p.favorite) - Number(a.p.favorite) || a.p.id.localeCompare(b.p.id));

  const priceCache = new Map<string, number>();
  const priceOf = (ingredientId: string): number => {
    const cached = priceCache.get(ingredientId);
    if (cached !== undefined) return cached;
    const ing = ingredientById.get(ingredientId);
    let price = ing?.avgPriceHufPerUnit ?? 0;
    const priced = productOptions(ingredientId).find((o) => o.p.priceHuf != null);
    if (priced) price = priced.p.priceHuf! / priced.size;
    priceCache.set(ingredientId, price);
    return price;
  };

  const packageFor = (ingredientId: string, need: number): PackageOption => {
    const options = productOptions(ingredientId);
    const favorites = options.filter((o) => o.p.favorite);
    const pool = favorites.length > 0 ? favorites : options;
    if (pool.length > 0) {
      // Least over-buying first, then the cheaper.
      const best = [...pool].sort((a, b) => {
        const overA = Math.ceil(need / a.size - EPS) * a.size - need;
        const overB = Math.ceil(need / b.size - EPS) * b.size - need;
        if (Math.abs(overA - overB) > EPS) return overA - overB;
        return (a.p.priceHuf ?? Infinity) - (b.p.priceHuf ?? Infinity);
      })[0]!;
      return {
        productId: best.p.id,
        size: best.size,
        price: best.p.priceHuf ?? best.size * priceOf(ingredientId),
      };
    }
    const ing = ingredientById.get(ingredientId);
    if (ing?.typicalPackageQty) {
      return { productId: null, size: ing.typicalPackageQty, price: ing.typicalPackageQty * priceOf(ingredientId) };
    }
    if (ing?.defaultUnit === 'db') return { productId: null, size: 1, price: priceOf(ingredientId) };
    return { productId: null, size: null, price: priceOf(ingredientId) };
  };

  const mealTypes = MEAL_ORDER.filter((m) => settings.mealTypes.includes(m));
  const slots: Slot[] = [];
  for (let day = 0; day < input.days; day++) {
    for (const mealType of mealTypes) {
      slots.push({ index: slots.length, day, date: addDays(input.startDate, day), mealType });
    }
  }

  const fixedBySlot = new Map<number, FixedMeal>();
  for (const f of input.fixedMeals ?? []) {
    const day = diffDays(input.startDate, f.date);
    const slot = slots.find((s) => s.day === day && s.mealType === f.mealType);
    if (slot) fixedBySlot.set(slot.index, f);
  }

  const blockedSlots = new Set<number>();
  for (const b of input.blockedSlots ?? []) {
    const day = diffDays(input.startDate, b.date);
    const slot = slots.find((s) => s.day === day && s.mealType === b.mealType);
    if (slot) blockedSlots.add(slot.index);
  }

  const equipment = new Set<string>(settings.equipment);
  const vegetarian = settings.diets.includes('vegetarian');
  const disliked = new Set(settings.dislikedRecipes ?? []);
  const allowedRecipe = (r: PlannerRecipe) => {
    if (disliked.has(r.id)) return false;
    if (!r.equipment.every((e) => equipment.has(e))) return false;
    if (vegetarian && !r.dietFlags.includes('vegetarian')) return false;
    if (r.activeMinutes > settings.cookingMinutesMax) return false;
    for (const line of r.lines) {
      if (line.optional) continue;
      if (line.ingredientId && excluded.has(line.ingredientId)) return false;
      if (line.groupId) {
        const members = (groupById.get(line.groupId) ?? []).filter((id) => !excluded.has(id));
        if (members.length === 0) return false;
      }
    }
    return true;
  };
  const candidatesByMealType = new Map<MealType, PlannerRecipe[]>();
  for (const m of mealTypes) {
    candidatesByMealType.set(
      m,
      input.recipes.filter((r) => r.mealTypes.includes(m) && allowedRecipe(r)).sort((a, b) => a.id.localeCompare(b.id)),
    );
  }

  const midShopDay = settings.midPeriodShopping && input.days >= 6 ? Math.floor(input.days / 2) : null;

  return {
    input,
    weights,
    days: input.days,
    portions: portionsPerMeal(settings),
    slots,
    ingredientById,
    recipeById,
    groupById,
    excluded,
    favorites: new Set(settings.favoriteRecipes ?? []),
    midShopDay,
    fixedBySlot,
    blockedSlots,
    candidatesByMealType,
    priceOf,
    packageFor,
    toDefaultUnit,
    gramsOf,
  };
}
