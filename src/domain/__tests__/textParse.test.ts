import ingredientsJson from '../../../seed/ingredients.json';
import { parseIngredientText, parseLine, splitItems } from '../textParse';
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
const byId = new Map(items.map((i) => [i.id, i]));

function one(text: string) {
  const [line] = parseIngredientText(text, items);
  return line!;
}

describe('splitItems', () => {
  it('splits on lines, commas and "és"', () => {
    expect(splitItems('2 tojás, 1,5 l tej\nfél kg krumpli és egy hagyma')).toEqual(['2 tojás', '1,5 l tej', 'fél kg krumpli', 'egy hagyma']);
  });
});

describe('parseIngredientText', () => {
  it('parses numbers with units', () => {
    expect(one('500 g csirkemell')).toMatchObject({ ingredientId: 'csirkemell', qty: 500, unit: 'g' });
    expect(one('500g csirkemell')).toMatchObject({ ingredientId: 'csirkemell', qty: 500 });
    expect(one('fél kg krumpli')).toMatchObject({ ingredientId: 'burgonya', qty: 500, unit: 'g' });
    expect(one('másfél liter tej')).toMatchObject({ ingredientId: 'tej', qty: 1500, unit: 'ml' });
    expect(one('20 dkg sajt')).toMatchObject({ ingredientId: 'trappista', qty: 200 });
    expect(one('1,5 kg rizs')).toMatchObject({ ingredientId: 'rizs', qty: 1500 });
  });

  it('handles pieces and word numbers', () => {
    expect(one('10 tojás')).toMatchObject({ ingredientId: 'tojas', qty: 10, unit: 'db' });
    expect(one('három alma')).toMatchObject({ ingredientId: 'alma', qty: 3 });
    expect(one('tojás 6')).toMatchObject({ ingredientId: 'tojas', qty: 6 });
    expect(one('2x tortilla')).toMatchObject({ ingredientId: 'tortilla', qty: 2 });
  });

  it('treats packages and bare numbers of non-piece items as packages', () => {
    const tejfol = byId.get('tejfol')!;
    expect(one('2 csomag tejföl')).toMatchObject({ ingredientId: 'tejfol', qty: 2 * tejfol.typicalPackageQty! });
    expect(one('2 tejföl')).toMatchObject({ ingredientId: 'tejfol', qty: 2 * tejfol.typicalPackageQty! });
    expect(one('doboz tejföl')).toMatchObject({ ingredientId: 'tejfol', qty: tejfol.typicalPackageQty! });
  });

  it('guesses a default amount when none is given', () => {
    expect(one('tejföl')).toMatchObject({ ingredientId: 'tejfol', qtyGuessed: true });
    expect(one('hagyma')).toMatchObject({ ingredientId: 'voroshagyma', qty: 1, qtyGuessed: true });
  });

  it('matches accusative and extra words', () => {
    expect(one('2 tejfölt')).toMatchObject({ ingredientId: 'tejfol' });
    expect(one('1 l bio tej')).toMatchObject({ ingredientId: 'tej', qty: 1000 });
  });

  it('falls back to one package for implausible amounts', () => {
    const tejfol = byId.get('tejfol')!;
    expect(one('tejföl 99999 g')).toMatchObject({ qty: tejfol.typicalPackageQty, qtyGuessed: true });
  });

  it('keeps unknown items for review', () => {
    expect(one('2 db avokádó')).toMatchObject({ ingredientId: null, name: 'avokádó', qty: 2, unit: 'db' });
  });
});

describe('volume for weighed foods', () => {
  const items = [
    { id: 'tejfol', name: 'Tejföl', aliases: [], defaultUnit: 'g' as const, unitWeightG: null, density: 1, typicalPackageQty: 330 },
    { id: 'sajt', name: 'Sajt', aliases: [], defaultUnit: 'g' as const, unitWeightG: null, density: null, typicalPackageQty: 250 },
  ];
  it('converts dl with a known density', () => {
    expect(parseLine('2 dl tejföl', items)).toMatchObject({ ingredientId: 'tejfol', qty: 200, qtyGuessed: false });
  });
  it('assumes about 1 g/ml without density and flags it', () => {
    expect(parseLine('1 dl sajt', items)).toMatchObject({ ingredientId: 'sajt', qty: 100, qtyGuessed: true });
  });
});

describe('kitchen measures', () => {
  const items = [
    { id: 'liszt', name: 'Liszt', aliases: [], defaultUnit: 'g' as const, unitWeightG: null, density: 0.55, typicalPackageQty: 1000 },
    { id: 'so', name: 'Só', aliases: [], defaultUnit: 'g' as const, unitWeightG: null, density: null, typicalPackageQty: 1000 },
  ];
  it('reads tablespoons by volume', () => {
    expect(parseLine('2 ek liszt', items)).toMatchObject({ ingredientId: 'liszt', qty: 16.5 });
  });
  it('reads teaspoons and pinches', () => {
    expect(parseLine('1 csipet só', items)).toMatchObject({ ingredientId: 'so', qty: 0.5 });
    expect(parseLine('1 teáskanál só', items)).toMatchObject({ ingredientId: 'so', qty: 5 });
  });
});
