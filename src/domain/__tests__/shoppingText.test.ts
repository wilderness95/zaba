import { shoppingListText, type ShoppingTextItem } from '../shoppingText';

const item = (p: Partial<ShoppingTextItem>): ShoppingTextItem => ({
  name: 'X',
  category: 'zöldség',
  qty: 1,
  unit: 'db',
  packages: 1,
  isProduct: false,
  costHuf: 100,
  checked: false,
  isStaple: false,
  ...p,
});
const meta = (c: string) => ({ label: c.toUpperCase(), order: c === 'zöldség' ? 1 : 2 });

describe('shoppingListText', () => {
  it('groups open items by category, staples last, with total', () => {
    const text = shoppingListText(
      [
        item({ name: 'Tejföl', category: 'tejtermék', qty: 330, unit: 'g', isProduct: true, costHuf: 529 }),
        item({ name: 'Hagyma', qty: 2 }),
        item({ name: 'Só', category: 'fűszer', qty: 1000, unit: 'g', isStaple: true, costHuf: 200 }),
        item({ name: 'Alma', checked: true }),
      ],
      meta,
    );
    expect(text).toBe(
      [
        'Bevásárlólista',
        '',
        'ZÖLDSÉG:',
        '- Hagyma: 2 db',
        '',
        'TEJTERMÉK:',
        '- Tejföl: 1 csomag (330 g)',
        '',
        'Ha nincs itthon:',
        '- Só: 1 kg',
        '',
        'Becsült összeg: 829 Ft',
      ].join('\n'),
    );
  });

  it('says so when everything is bought', () => {
    expect(shoppingListText([item({ checked: true })], meta)).toBe('Bevásárlólista: minden megvan.');
  });
});
