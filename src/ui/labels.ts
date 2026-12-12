import type { Storage, Unit } from '@/domain/types';

export const STORAGE_LABELS: Record<Storage, string> = {
  fridge: 'Hűtő',
  freezer: 'Fagyasztó',
  pantry: 'Kamra',
};

export const STORAGE_OPTIONS = (Object.keys(STORAGE_LABELS) as Storage[]).map((value) => ({
  value,
  label: STORAGE_LABELS[value],
}));

export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: 'g', label: 'g' },
  { value: 'ml', label: 'ml' },
  { value: 'db', label: 'db' },
];

import type { MealType } from '@/domain/types';

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Reggeli',
  lunch: 'Ebéd',
  dinner: 'Vacsora',
  snack: 'Nasi',
};

export const MEAL_ICONS: Record<MealType, string> = {
  breakfast: 'coffee-outline',
  lunch: 'food-outline',
  dinner: 'food-variant',
  snack: 'food-apple-outline',
};
