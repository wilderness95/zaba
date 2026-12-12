import type { Unit } from './types';

export interface UnitInfo {
  /** Weight of one piece in grams (needed for db <-> g). */
  unitWeightG: number | null;
  /** g per ml (needed for ml <-> g). */
  density: number | null;
}

/** Converts a quantity between units of one ingredient. Returns null if not convertible. */
export function convertQty(qty: number, from: Unit, to: Unit, info: UnitInfo): number | null {
  if (from === to) return qty;
  const grams = toGrams(qty, from, info);
  if (grams === null) return null;
  return fromGrams(grams, to, info);
}

function toGrams(qty: number, unit: Unit, { unitWeightG, density }: UnitInfo): number | null {
  switch (unit) {
    case 'g':
      return qty;
    case 'ml':
      return density ? qty * density : null;
    case 'db':
      return unitWeightG ? qty * unitWeightG : null;
  }
}

function fromGrams(grams: number, unit: Unit, { unitWeightG, density }: UnitInfo): number | null {
  switch (unit) {
    case 'g':
      return grams;
    case 'ml':
      return density ? grams / density : null;
    case 'db':
      return unitWeightG ? grams / unitWeightG : null;
  }
}
