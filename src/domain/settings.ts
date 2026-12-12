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
};
