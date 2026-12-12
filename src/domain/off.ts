import type { Unit } from './types';

/** The parts of an Open Food Facts product the app uses. */
export interface OffProduct {
  code: string;
  name: string;
  brand: string | null;
  /** Total package quantity, if it could be read. */
  packageQty: number | null;
  unit: Unit | null;
  kcalPer100: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

/**
 * Reads a package size like "330 g", "1 l", "1,5 L", "6 x 40 g", "500ml", "10 db".
 * Multi-packs are multiplied out. Returns null when not understood.
 */
export function parseOffQuantity(raw: string | null | undefined): { qty: number; unit: Unit } | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(',', '.').replace(/\s+/g, ' ').trim();
  const m = /(?:(\d+(?:\.\d+)?)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|gr|mg|l|dl|cl|ml|db|pcs|pieces|darab|st)\b/.exec(s);
  if (!m) return null;
  const count = m[1] ? Number(m[1]) : 1;
  const n = Number(m[2]) * count;
  switch (m[3]) {
    case 'kg':
      return { qty: n * 1000, unit: 'g' };
    case 'g':
    case 'gr':
      return { qty: n, unit: 'g' };
    case 'mg':
      return { qty: n / 1000, unit: 'g' };
    case 'l':
      return { qty: n * 1000, unit: 'ml' };
    case 'dl':
      return { qty: n * 100, unit: 'ml' };
    case 'cl':
      return { qty: n * 10, unit: 'ml' };
    case 'ml':
      return { qty: n, unit: 'ml' };
    default:
      return { qty: n, unit: 'db' };
  }
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
};

/** Converts a raw OFF product object (API v2 fields) into an OffProduct, or null if unusable. */
export function toOffProduct(raw: Record<string, unknown> | null | undefined): OffProduct | null {
  if (!raw) return null;
  const name = String(raw.product_name_hu || raw.product_name || raw.generic_name || '').trim();
  const code = String(raw.code ?? '').trim();
  if (!name || !code) return null;
  const nutr = (raw.nutriments ?? {}) as Record<string, unknown>;
  let kcal = num(nutr['energy-kcal_100g']);
  if (kcal === null) {
    const kj = num(nutr['energy_100g']);
    if (kj !== null) kcal = Math.round(kj / 4.184);
  }
  const q = parseOffQuantity(raw.quantity as string | undefined);
  // Classic API: "Mizo, Sole"; search-a-licious: ["xx:Mizo", ...].
  const brandList = Array.isArray(raw.brands) ? raw.brands.map(String) : String(raw.brands ?? '').split(',');
  const brand = brandList[0]?.replace(/^[a-z]{2}:/, '').trim() || null;
  return {
    code,
    name,
    brand,
    packageQty: q?.qty ?? null,
    unit: q?.unit ?? null,
    kcalPer100: kcal,
    protein: num(nutr['proteins_100g']),
    carbs: num(nutr['carbohydrates_100g']),
    fat: num(nutr['fat_100g']),
  };
}

/** True for EAN-8 / UPC-A / EAN-13 / GTIN-14 shaped codes with a valid check digit. */
export function isValidBarcode(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}
