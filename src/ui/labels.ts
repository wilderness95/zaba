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
