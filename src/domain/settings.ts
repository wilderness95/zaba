import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  adults: 2,
  children: 0,
  childPortionRatio: 0.5,
  mealTypes: ['lunch', 'dinner'],
  cookingMinutesMin: 30,
  cookingMinutesMax: 60,
  allowLeftovers: true,
  allergies: [],
  excludedIngredients: [],
  diets: [],
  equipment: ['stovetop', 'oven', 'microwave', 'airfryer'],
  weeklyBudgetHuf: null,
  kcalTarget: null,
  kcalTolerance: 100,
  defaultPlanDays: 7,
  minPlanDays: 2,
  midPeriodShopping: false,
  favoriteRecipes: [],
  dislikedRecipes: [],
  onboarded: false,
  remindersEnabled: false,
  reminderHour: 8,
};

/** Fills missing keys (e.g. settings saved by an older app version) with defaults. */
export function withDefaults(partial: Partial<Settings> | null | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(partial ?? {}) };
}

export type SettingsErrors = Partial<Record<keyof Settings, string>>;

/** Returns field errors in Hungarian (empty object = valid). */
export function validateSettings(s: Settings): SettingsErrors {
  const e: SettingsErrors = {};
  const isInt = (n: number) => Number.isInteger(n);
  if (!isInt(s.adults) || s.adults < 0) e.adults = 'Nemnegatív egész szám legyen.';
  if (!isInt(s.children) || s.children < 0) e.children = 'Nemnegatív egész szám legyen.';
  if (s.adults + s.children === 0) e.adults = 'Legalább egy főre kell főzni.';
  if (!(s.childPortionRatio > 0 && s.childPortionRatio <= 1)) e.childPortionRatio = '0 és 1 közötti szám legyen (pl. 0,5).';
  if (s.mealTypes.length === 0) e.mealTypes = 'Válassz legalább egy étkezést.';
  if (s.cookingMinutesMin < 0) e.cookingMinutesMin = 'Nem lehet negatív.';
  if (s.cookingMinutesMax < 10) e.cookingMinutesMax = 'Legalább 10 perc legyen.';
  if (s.cookingMinutesMin > s.cookingMinutesMax) e.cookingMinutesMin = 'A minimum nem lehet nagyobb a maximumnál.';
  if (s.equipment.length === 0) e.equipment = 'Legalább egy eszköz kell.';
  if (s.weeklyBudgetHuf !== null && !(s.weeklyBudgetHuf > 0)) e.weeklyBudgetHuf = 'Pozitív szám legyen, vagy hagyd üresen.';
  if (s.kcalTarget !== null && !(s.kcalTarget >= 800 && s.kcalTarget <= 6000)) {
    e.kcalTarget = '800 és 6000 közötti érték legyen, vagy hagyd üresen.';
  }
  if (!(s.kcalTolerance >= 0)) e.kcalTolerance = 'Nem lehet negatív.';
  if (!isInt(s.defaultPlanDays) || s.defaultPlanDays < s.minPlanDays || s.defaultPlanDays > 28) {
    e.defaultPlanDays = `${s.minPlanDays} és 28 nap között legyen.`;
  }
  return e;
}
