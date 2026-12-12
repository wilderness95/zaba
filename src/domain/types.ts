export type Unit = 'g' | 'ml' | 'db';
export type Storage = 'fridge' | 'freezer' | 'pantry';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Equipment = 'stovetop' | 'oven' | 'microwave' | 'airfryer';

export interface Settings {
  adults: number;
  children: number;
  /** A child portion as a fraction of an adult portion. */
  childPortionRatio: number;
  mealTypes: MealType[];
  cookingMinutesMin: number;
  cookingMinutesMax: number;
  allowLeftovers: boolean;
  allergies: string[];
  excludedIngredients: string[];
  diets: string[];
  equipment: Equipment[];
  weeklyBudgetHuf: number | null;
  /** kcal per adult per day. */
  kcalTarget: number | null;
  kcalTolerance: number;
  defaultPlanDays: number;
  minPlanDays: number;
  /** Allow a second shopping trip mid-period for plans of 6+ days. */
  midPeriodShopping: boolean;
  /** Recipes the household likes: planned more often. */
  favoriteRecipes: string[];
  /** Recipes never to plan. */
  dislikedRecipes: string[];
  /** True once the first-run setup was completed or skipped. */
  onboarded: boolean;
  /** Morning notification about expiring food and the day's meals (phone only). */
  remindersEnabled: boolean;
  reminderHour: number;
}
