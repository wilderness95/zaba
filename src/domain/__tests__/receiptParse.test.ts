import ingredientsJson from '../../../seed/ingredients.json';
import { parseReceipt } from '../receiptParse';
import type { ParseIngredient } from '../textParse';

const items: ParseIngredient[] = (ingredientsJson as Record<string, unknown>[]).map((i) => ({
  id: i.id as string,
  name: i.name as string,
  aliases: (i.aliases as string[]) ?? [],
  defaultUnit: i.default_unit as ParseIngredient['defaultUnit'],
  unitWeightG: (i.unit_weight_g as number | null) ?? null,
  density: (i.density as number | null) ?? null,
  typicalPackageQty: (i.typical_package_qty as number | null) ?? null,
}));

const RECEIPT = `
SPAR MAGYARORSZÁG KFT.
2060 Bicske, Kanizsai u. 1.
ADÓSZÁM: 10485824-2-07
NYUGTA
TEJFÖL 20% 330G        C00     529
TOJÁS M 10DB           C00     899
TEJ 2,8% 1L            C00     389
2 X 389
BURGONYA               C00     612
1,224 KG X 500 FT/KG
CSIRKEMELL FILÉ        C00   2 499
ÖSSZESEN:                     5 317
BANKKÁRTYA                    5 317
KÖSZÖNJÜK A VÁSÁRLÁST!
`;

describe('parseReceipt', () => {
  const lines = parseReceipt(RECEIPT, items);

  it('keeps only product lines', () => {
    expect(lines.map((l) => l.ingredientId)).toEqual(['tejfol', 'tojas', 'tej', 'burgonya', 'csirkemell']);
  });

  it('reads sizes, multipliers, weights and prices', () => {
    expect(lines[0]).toMatchObject({ qty: 330, unit: 'g', priceHuf: 529 });
    expect(lines[1]).toMatchObject({ qty: 10, unit: 'db', priceHuf: 899 });
    expect(lines[2]).toMatchObject({ qty: 2000, unit: 'ml' });
    expect(lines[3]).toMatchObject({ qty: 1224, unit: 'g', qtyGuessed: false });
    expect(lines[4]).toMatchObject({ priceHuf: 2499 });
  });
});

import { rowsFromBoxes } from '../receiptParse';

describe('OCR noise', () => {
  it('ignores misread percent signs and VAT codes', () => {
    const [line] = parseReceipt('TEJFÖL 202 330G coo 529', items);
    expect(line).toMatchObject({ ingredientId: 'tejfol', qty: 330, priceHuf: 529 });
  });

  it('reads a misread gram sign and dashes', () => {
    const lines = parseReceipt('TEJFÖL 20X 3306 cso — 529\nTRAPPISTA SAJT 2506 Co — 1099', items);
    expect(lines[0]).toMatchObject({ ingredientId: 'tejfol', qty: 330, priceHuf: 529 });
    expect(lines[1]).toMatchObject({ ingredientId: 'trappista', qty: 250, priceHuf: 1099 });
  });
});

describe('rowsFromBoxes', () => {
  it('joins name and price columns into rows', () => {
    const text = rowsFromBoxes([
      { text: '529', left: 300, top: 101, height: 20 },
      { text: 'TEJFÖL 20% 330G', left: 10, top: 100, height: 20 },
      { text: 'TOJÁS M 10DB', left: 10, top: 130, height: 20 },
      { text: '899', left: 300, top: 132, height: 20 },
    ]);
    expect(text).toBe('TEJFÖL 20% 330G   529\nTOJÁS M 10DB   899');
  });
});
