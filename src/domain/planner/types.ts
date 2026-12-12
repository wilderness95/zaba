import type { MealType, Settings, Unit } from '../types';

export interface PlannerIngredient {
  id: string;
  name: string;
  category: string;
  defaultUnit: Unit;
  unitWeightG: number | null;
  density: number | null;
  shelfLifeDays: number | null;
  shelfLifeOpenedDays: number | null;
  isStaple: boolean;
  typicalPackageQty: number | null;
  kcalPer100: number | null;
  avgPriceHufPerUnit: number | null;
}

export interface PlannerRecipeLine {
  ingredientId: string | null;
  groupId: string | null;
  qty: number;
  unit: Unit;
  optional: boolean;
}

export interface PlannerRecipe {
  id: string;
  name: string;
  servings: number;
  activeMinutes: number;
  equipment: string[];
  mealTypes: MealType[];
  dietFlags: string[];
  leftoverFriendly: boolean;
  maxLeftoverDays: number | null;
  lines: PlannerRecipeLine[];
}

export interface PlannerProduct {
  id: string;
  ingredientId: string;
  packageQty: number;
  unit: Unit;
  priceHuf: number | null;
  favorite: boolean;
}

export interface PlannerPantryLot {
  ingredientId: string;
  qty: number;
  unit: Unit;
  /** Effective "use by" date (already shortened after opening), or null. */
  expiresOn: string | null;
  opened: boolean;
  level: 'ok' | 'low' | 'out' | null;
}

/** A meal the planner must keep in its slot (locked or already decided). */
export interface FixedMeal {
  date: string;
  mealType: MealType;
  recipeId: string;
  /** Portions cooked (≥ household portions; more means leftovers). */
  cookServings: number;
}

/** A dish already cooked whose leftovers can be eaten in the plan. */
export interface PreparedDish {
  /** Id of the meal that produced it (used as leftoverOf reference: "ext:<sourceId>"). */
  sourceId: string;
  recipeId: string;
  servings: number;
  /** Last day it can be eaten. */
  expiresOn: string;
  kcalPerPortion: number | null;
  costPerPortion: number;
}

export interface PlannerWeights {
  /** Per forint of food that spoils or is left over. */
  waste: number;
  /** Per forint spent. */
  purchase: number;
  /** Per distinct purchase (prefer fewer items). */
  purchaseItem: number;
  /** Reward per forint of soon-expiring pantry food used (search heuristic). */
  urgencyBonus: number;
  /** Per forint over the budget. */
  budget: number;
  /** Per kcal per day outside the tolerance. */
  kcal: number;
  /** Same recipe cooked twice on the same day. */
  repeatSameDay: number;
  /** Same recipe cooked on consecutive days. */
  repeatConsecutive: number;
  /** Each cooking of a recipe beyond the second within the plan. */
  repeatExtra: number;
  /** An empty slot (no feasible recipe). */
  skip: number;
  /** Reward for cooking a favourite recipe (per cooking, not for leftovers). */
  favorite: number;
  /** Search heuristic: share of the value of lots that will expire within the plan. */
  risk: number;
}

export interface PlanInput {
  startDate: string;
  days: number;
  settings: Settings;
  ingredients: PlannerIngredient[];
  recipes: PlannerRecipe[];
  groups: { id: string; ingredientIds: string[] }[];
  products: PlannerProduct[];
  pantry: PlannerPantryLot[];
  fixedMeals?: FixedMeal[];
  /** Slots already taken (cooked or skipped meals): left empty without penalty. */
  blockedSlots?: { date: string; mealType: MealType }[];
  /** Leftovers already in the fridge. */
  dishes?: PreparedDish[];
  weights?: Partial<PlannerWeights>;
  beamWidth?: number;
  /** Time budget of the local improvement phase. */
  timeBudgetMs?: number;
}

export interface UsedIngredient {
  ingredientId: string;
  qty: number;
  /** Always the ingredient's default unit. */
  unit: Unit;
  source: 'pantry' | 'purchase';
}

export interface PlannedMealResult {
  key: string;
  date: string;
  dayIndex: number;
  mealType: MealType;
  recipeId: string;
  /** Adult-equivalent portions eaten in this slot. */
  servings: number;
  /** Portions cooked (0 for a leftover meal). */
  cookServings: number;
  isLeftover: boolean;
  leftoverOfKey: string | null;
  /** Cooked more than eaten: the rest is a leftover dish for a later meal. */
  makesLeftover: boolean;
  ingredients: UsedIngredient[];
  kcalPerPortion: number | null;
  costHuf: number;
  activeMinutes: number;
}

export interface PurchaseLine {
  ingredientId: string;
  productId: string | null;
  packages: number;
  /** Size of one package in the default unit (null when bought loose). */
  packageQty: number | null;
  qty: number;
  unit: Unit;
  costHuf: number;
  shopDate: string;
  isStaple: boolean;
}

export interface WasteLine {
  ingredientId: string | null;
  recipeId: string | null;
  qty: number;
  unit: Unit | 'adag';
  valueHuf: number;
  reason: 'expires' | 'left_at_end' | 'leftover_dish';
  date: string;
}

export interface PlanSummary {
  totalCostHuf: number;
  budgetHuf: number | null;
  /** Planned kcal per adult portion, per day (null if no nutrition data). */
  kcalPerAdultByDay: (number | null)[];
  /** Expected kcal of the planned meal types per adult and day. */
  kcalTargetPerDay: number | null;
  wasteValueHuf: number;
  waste: WasteLine[];
  endStock: { ingredientId: string; qty: number; unit: Unit; expiresOn: string | null }[];
  warnings: string[];
}

export interface PlanResult {
  meals: PlannedMealResult[];
  shopping: PurchaseLine[];
  summary: PlanSummary;
  score: number;
}

export interface MealPlanner {
  plan(input: PlanInput): PlanResult;
}
