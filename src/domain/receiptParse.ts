import { normalizeText } from './search';
import { parseLine, type ParseIngredient, type ParsedLine } from './textParse';
import { convertQty } from './units';

export interface ReceiptLine extends ParsedLine {
  /** Line total in HUF, if it could be read. */
  priceHuf: number | null;
}

/** Lines that are never products (totals, payment, tax, shop data). Normalized, accent-free. */
const SKIP_WORDS = [
  'osszesen',
  'osszeg',
  'fizetendo',
  'kartya',
  'keszpenz',
  'visszajaro',
  'kerekites',
  'afa',
  'adoszam',
  'nyugta',
  'blokk',
  'penztar',
  'koszonjuk',
  'tranzakcio',
  'engedely',
  'bankkartya',
  'egyenleg',
  'kedvezmeny',
  'arengedmeny',
  'akcio',
  'betetdij',
  'visszavalt',
  'szamla',
  'kft',
  'zrt',
  'nyitva',
  'telefon',
  'datum',
  'ap ',
  'nav ',
];

/** "2 X 349", "2 DB X 349,00" — a quantity line for the item above. */
const MULTI_RE = /^(\d+)\s*(?:db\s*)?[x×*]\s*\d/i;
/** "1,234 KG X 499 FT/KG" — a weighed item. */
const WEIGHT_RE = /^(\d+[.,]\d+)\s*kg\s*[x×*]/i;

/** Removes trailing price, VAT code and currency: "TEJFOL 330G   C00   529" -> "TEJFOL 330G". */
function stripTail(line: string): { text: string; price: number | null } {
  const tokens = line.trim().split(/\s+/);
  let price: number | null = null;
  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1]!;
    if (/^(ft|huf|[-–—_=]*)$/i.test(last) || /^[a-e][0os]{0,2}$/i.test(last) || /^[*#|]+$/.test(last)) {
      tokens.pop();
      continue;
    }
    if (price === null && /^-?\d{1,3}(?:[ .]\d{3})*(?:,\d{2})?$|^-?\d+(?:[.,]\d{2})?$/.test(last)) {
      // A bare number at the end is the price, unless it is glued to a unit ("330G" was split before).
      const prev = tokens[tokens.length - 2] ?? '';
      if (/^(g|kg|dkg|l|ml|dl|db)$/i.test(prev)) break;
      price = Math.round(Number(last.replace(/[ .](?=\d{3})/g, '').replace(',', '.')));
      tokens.pop();
      // Thousands separated by a space: "2 499".
      const before = tokens[tokens.length - 1] ?? '';
      if (/^\d{3}(,\d{2})?$/.test(last) && /^\d{1,3}$/.test(before) && tokens.length > 1) {
        price = Number(before) * 1000 + price;
        tokens.pop();
      }
      continue;
    }
    break;
  }
  return { text: tokens.join(' '), price };
}

/**
 * OCR often reads a glued gram sign as a digit: "330G" -> "3306", "250G" -> "2509".
 * A trailing 3–5 digit number ending in 6/9 whose front part is a round package size
 * (divisible by 5) is read as grams.
 */
export function fixOcrUnits(text: string): string {
  return text.replace(/(^|\s)(\d{2,4})[69](?=$)/, (m, pre: string, base: string) =>
    Number(base) % 5 === 0 ? `${pre}${base} g` : m,
  );
}

/**
 * Turns OCR text of a Hungarian shop receipt into item lines. Shop header, totals and payment
 * lines are skipped; "2 X 349" and "1,234 KG X ..." lines adjust the item above.
 */
export function parseReceipt<T extends ParseIngredient>(text: string, items: T[]): ReceiptLine[] {
  const out: ReceiptLine[] = [];
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (line.length < 3) continue;
    const norm = normalizeText(line);
    const prev = out[out.length - 1];

    const weight = WEIGHT_RE.exec(line);
    if (weight && prev) {
      const kg = Number(weight[1]!.replace(',', '.'));
      const ing = prev.ingredientId ? byId.get(prev.ingredientId) : undefined;
      prev.qty = ing ? convertQty(kg * 1000, 'g', ing.defaultUnit, ing) : kg * 1000;
      if (prev.qty !== null) prev.qty = Math.round(prev.qty * 100) / 100;
      prev.qtyGuessed = false;
      continue;
    }
    const multi = MULTI_RE.exec(line);
    if (multi && prev) {
      const n = Number(multi[1]);
      if (prev.qty !== null && n > 1) prev.qty = Math.round(prev.qty * n * 100) / 100;
      continue;
    }

    if (SKIP_WORDS.some((w) => norm.includes(w))) continue;
    // Shop address: "2060 Bicske, Kanizsai u. 1."
    if (/^\d{4} [a-z]/.test(norm) || /\b(u\.|utca|ut|ter|krt\.?)( |$)/.test(norm)) continue;
    // Needs at least 3 letters to be a product name.
    if ((norm.match(/[a-z]/g) ?? []).length < 3) continue;

    const { text: tailless, price } = stripTail(line);
    const parsed = parseLine(fixOcrUnits(tailless), items);
    out.push({ ...parsed, raw: line, priceHuf: price });
  }
  return out;
}

export interface TextBox {
  text: string;
  left: number;
  top: number;
  height: number;
}

/**
 * Rebuilds receipt rows from OCR line boxes. OCR engines often return the name column and the
 * price column as separate blocks; joining boxes whose vertical centres are close restores
 * "TEJFÖL 330G   529" rows.
 */
export function rowsFromBoxes(boxes: TextBox[]): string {
  const sorted = [...boxes].filter((b) => b.text.trim()).sort((a, b) => a.top + a.height / 2 - (b.top + b.height / 2));
  const rows: TextBox[][] = [];
  for (const box of sorted) {
    const centre = box.top + box.height / 2;
    const row = rows[rows.length - 1];
    const first = row?.[0];
    if (row && first && Math.abs(first.top + first.height / 2 - centre) < Math.min(first.height, box.height) * 0.6) {
      row.push(box);
    } else {
      rows.push([box]);
    }
  }
  return rows.map((r) => r.sort((a, b) => a.left - b.left).map((b) => b.text.trim()).join('   ')).join('\n');
}
