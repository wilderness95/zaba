import { normalizeText, searchIngredients } from './search';
import type { Unit } from './types';
import { convertQty } from './units';

export interface ParseIngredient {
  id: string;
  name: string;
  aliases: string[];
  defaultUnit: Unit;
  unitWeightG: number | null;
  density: number | null;
  typicalPackageQty: number | null;
  isStaple?: boolean;
}

export interface ParsedLine {
  /** The original text piece. */
  raw: string;
  /** Text left after removing the quantity (used for matching). */
  name: string;
  ingredientId: string | null;
  /** Quantity in the ingredient's default unit (or in `unit` when no ingredient matched). */
  qty: number | null;
  unit: Unit | null;
  /** True when no amount was written and a default was assumed. */
  qtyGuessed: boolean;
}

const WORD_NUMBERS: Record<string, number> = {
  fel: 0.5,
  masfel: 1.5,
  ketto: 2,
  egy: 1,
  ket: 2,
  harom: 3,
  negy: 4,
  ot: 5,
  hat: 6,
  het: 7,
  nyolc: 8,
  kilenc: 9,
  tiz: 10,
  tucat: 12,
};

/** Unit words (normalized) → base unit and multiplier. 'pkg' means "one package". */
const UNITS: Record<string, { unit: Unit | 'pkg'; factor: number }> = {
  g: { unit: 'g', factor: 1 },
  gr: { unit: 'g', factor: 1 },
  gramm: { unit: 'g', factor: 1 },
  dkg: { unit: 'g', factor: 10 },
  deka: { unit: 'g', factor: 10 },
  kg: { unit: 'g', factor: 1000 },
  kilo: { unit: 'g', factor: 1000 },
  kilogramm: { unit: 'g', factor: 1000 },
  ml: { unit: 'ml', factor: 1 },
  cl: { unit: 'ml', factor: 10 },
  dl: { unit: 'ml', factor: 100 },
  deci: { unit: 'ml', factor: 100 },
  l: { unit: 'ml', factor: 1000 },
  liter: { unit: 'ml', factor: 1000 },
  // Kitchen measures (recipes): spoons and cups by volume.
  ek: { unit: 'ml', factor: 15 },
  evokanal: { unit: 'ml', factor: 15 },
  evokanalnyi: { unit: 'ml', factor: 15 },
  kk: { unit: 'ml', factor: 5 },
  teaskanal: { unit: 'ml', factor: 5 },
  teaskanalnyi: { unit: 'ml', factor: 5 },
  mk: { unit: 'ml', factor: 2 },
  mokkaskanal: { unit: 'ml', factor: 2 },
  bogre: { unit: 'ml', factor: 250 },
  csesze: { unit: 'ml', factor: 250 },
  csipet: { unit: 'g', factor: 0.5 },
  db: { unit: 'db', factor: 1 },
  darab: { unit: 'db', factor: 1 },
  gerezd: { unit: 'db', factor: 1 },
  fej: { unit: 'db', factor: 1 },
  szal: { unit: 'db', factor: 1 },
  csomag: { unit: 'pkg', factor: 1 },
  cs: { unit: 'pkg', factor: 1 },
  doboz: { unit: 'pkg', factor: 1 },
  dobozos: { unit: 'pkg', factor: 1 },
  doboznyi: { unit: 'pkg', factor: 1 },
  uveg: { unit: 'pkg', factor: 1 },
  zacsko: { unit: 'pkg', factor: 1 },
  tasak: { unit: 'pkg', factor: 1 },
  pohar: { unit: 'pkg', factor: 1 },
  tabla: { unit: 'pkg', factor: 1 },
  konzerv: { unit: 'pkg', factor: 1 },
  rud: { unit: 'pkg', factor: 1 },
};

/** Splits free text into item pieces: lines, commas, semicolons, " és ", " meg ". */
export function splitItems(text: string): string[] {
  return text
    .split(/[\n;]+|,(?!\d)|(?<!\d),|\s+(?:és|meg|valamint)\s+/i)
    .map((s) => s.replace(/^[\s\-*•·]+/, '').trim())
    .filter((s) => s.length > 0);
}

function parseNumber(token: string): number | null {
  const t = token.replace(',', '.');
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const w = WORD_NUMBERS[normalizeText(token)];
  return w ?? null;
}

/** Strips common Hungarian suffixes so "tejfölt", "csomagot" etc. still match. */
function unitOf(token: string): { unit: Unit | 'pkg'; factor: number } | null {
  const n = normalizeText(token).replace(/\.$/, '');
  if (UNITS[n]) return UNITS[n];
  for (const suffix of ['ot', 'et', 'at', 'ből', 'bol', 't', 'nyi', 'os', 'es']) {
    const stem = n.endsWith(suffix) ? n.slice(0, -suffix.length) : null;
    if (stem && UNITS[stem]) return UNITS[stem];
  }
  return null;
}

/** Finds the best ingredient for a name, also trying without accusative endings. */
export function matchIngredient<T extends ParseIngredient>(items: T[], name: string): T | null {
  const q = normalizeText(name);
  if (!q) return null;
  const tries = [q];
  const words = q.split(' ');
  // Last word without accusative: "reszelt sajtot" -> "reszelt sajt".
  const last = words[words.length - 1] ?? '';
  for (const suffix of ['ot', 'et', 'at', 'ot', 't']) {
    if (last.length > suffix.length + 2 && last.endsWith(suffix)) {
      tries.push([...words.slice(0, -1), last.slice(0, -suffix.length)].join(' '));
    }
  }
  // Single words (longest first) as a fallback: "bio teljes tej" -> "tej".
  if (words.length > 1) tries.push(...[...words].sort((a, b) => b.length - a.length).filter((w) => w.length >= 3));
  for (const t of tries) {
    const found = searchIngredients(items, t, 1)[0];
    if (found) return found;
  }
  return null;
}

/** Parses one item like "2 csomag tejföl", "fél kg krumpli", "tojás 10", "1,5 l tej". */
export function parseLine<T extends ParseIngredient>(raw: string, items: T[]): ParsedLine {
  // Separate glued numbers and units: "500g" -> "500 g", "2x" -> "2".
  const prepared = raw
    .replace(/(\d)([a-zA-Záéíóöőúüű])/g, '$1 $2')
    // "2x tortilla" / "2 x tortilla": a count only at the start (mid-line "20X" is usually a misread "20%").
    .replace(/^(\d{1,2})\s*x\b/i, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = prepared.split(' ');

  let amount: number | null = null;
  let unitInfo: { unit: Unit | 'pkg'; factor: number } | null = null;
  const nameTokens: string[] = [];
  // A number followed by a unit ("330 g") wins over a bare number elsewhere ("Tej 2,8% 1 l", OCR noise).
  const pairAt = tokens.findIndex((t, i) => parseNumber(t) !== null && i + 1 < tokens.length && unitOf(tokens[i + 1]!) !== null);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const num: number | null = amount === null && (pairAt < 0 || i === pairAt) ? parseNumber(tok) : null;
    if (num !== null) {
      // "egy" inside a name is rare; accept it as a number only before a unit or at the start.
      amount = num;
      const next = tokens[i + 1];
      const u = next ? unitOf(next) : null;
      if (u) {
        unitInfo = u;
        i++;
      }
      continue;
    }
    if (!unitInfo && amount === null && i === 0) {
      const u = unitOf(tok);
      if (u && tokens.length > 1) {
        // "csomag tejföl" = one package.
        unitInfo = u;
        amount = 1;
        continue;
      }
    }
    nameTokens.push(tok);
  }
  const name = nameTokens.join(' ').trim();
  const ing = matchIngredient(items, name);

  if (!ing) {
    const unit = unitInfo && unitInfo.unit !== 'pkg' ? unitInfo.unit : amount !== null ? 'db' : null;
    return {
      raw,
      name,
      ingredientId: null,
      qty: amount !== null ? amount * (unitInfo?.factor ?? 1) : null,
      unit,
      qtyGuessed: amount === null,
    };
  }

  let qty: number | null = null;
  let guessed = false;
  if (amount === null) {
    guessed = true;
    qty = ing.defaultUnit === 'db' ? 1 : ing.typicalPackageQty;
  } else if (!unitInfo) {
    // Bare number: pieces for db items, packages otherwise ("2 tejföl" = 2 cups).
    if (ing.defaultUnit === 'db') qty = amount;
    else qty = ing.typicalPackageQty ? amount * ing.typicalPackageQty : null;
    if (qty === null) guessed = true;
  } else if (unitInfo.unit === 'pkg') {
    qty = ing.typicalPackageQty ? amount * ing.typicalPackageQty : ing.defaultUnit === 'db' ? amount : null;
    if (qty === null) guessed = true;
  } else {
    qty = convertQty(amount * unitInfo.factor, unitInfo.unit, ing.defaultUnit, ing);
    if (qty === null && (unitInfo.unit === 'ml' || unitInfo.unit === 'g') && ing.defaultUnit !== 'db') {
      // Volume given for a weighed food (or the other way round) without a known density: about 1 g/ml.
      qty = amount * unitInfo.factor;
      guessed = true;
    }
    if (qty === null) guessed = true;
  }
  // Implausible amounts (typos, OCR noise) fall back to one package and get flagged.
  const usual = ing.typicalPackageQty ?? (ing.defaultUnit === 'db' ? 10 : 1000);
  if (qty !== null && qty > usual * 20) {
    qty = ing.defaultUnit === 'db' ? 1 : ing.typicalPackageQty;
    guessed = true;
  }
  if (qty !== null) qty = Math.round(qty * 100) / 100;
  return { raw, name, ingredientId: ing.id, qty, unit: ing.defaultUnit, qtyGuessed: guessed };
}

export function parseIngredientText<T extends ParseIngredient>(text: string, items: T[]): ParsedLine[] {
  return splitItems(text).map((s) => parseLine(s, items));
}
