import type { Settings } from './types';

/** Adult-equivalent portions per meal: adults + children × child ratio. */
export function portionsPerMeal(s: Pick<Settings, 'adults' | 'children' | 'childPortionRatio'>): number {
  return s.adults + s.children * s.childPortionRatio;
}

/** Household kcal per day for a per-adult target (children count by the same ratio). */
export function householdKcalTarget(s: Pick<Settings, 'adults' | 'children' | 'childPortionRatio' | 'kcalTarget'>): number | null {
  return s.kcalTarget === null ? null : s.kcalTarget * portionsPerMeal(s);
}
