import type { Unit } from './types';

/** Parses "1,5" or "1.5" (Hungarian or English decimal). Returns null if not a number. */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Formats a number with Hungarian decimal comma, max. 2 decimals ("1,5"). */
export function formatNumber(n: number, maxDecimals = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(n * factor) / factor;
  return String(rounded).replace('.', ',');
}

export function formatQty(qty: number, unit: Unit): string {
  if (unit === 'g' && qty >= 1000) return `${formatNumber(qty / 1000)} kg`;
  if (unit === 'ml' && qty >= 1000) return `${formatNumber(qty / 1000)} l`;
  return `${formatNumber(qty)} ${unit}`;
}

export function formatHuf(n: number): string {
  return `${Math.round(n).toLocaleString('hu-HU').replace(/,/g, ' ')} Ft`;
}

export const UNIT_LABELS: Record<Unit, string> = { g: 'g', ml: 'ml', db: 'db' };

/** Rounds a recipe quantity to something measurable: pieces to ½, grams/ml to 5 (or 1 below 20). */
export function roundForCooking(qty: number, unit: Unit): number {
  if (unit === 'db') return Math.max(0.5, Math.round(qty * 2) / 2);
  if (qty < 20) return Math.max(1, Math.round(qty));
  return Math.round(qty / 5) * 5;
}

export function formatCookingQty(qty: number, unit: Unit): string {
  return formatQty(roundForCooking(qty, unit), unit);
}
