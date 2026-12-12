import { seedData } from '../data';
import { validateSeed } from '../validateSeed';

describe('seed data', () => {
  it('is consistent (references, ids, units)', () => {
    expect(validateSeed(seedData)).toEqual([]);
  });

  it('reports unknown references', () => {
    const broken = {
      ...seedData,
      recipes: [{ ...seedData.recipes[0]!, ingredients: [{ ingredient_id: 'nincs-ilyen', qty: 1, unit: 'g' as const }] }],
    };
    expect(validateSeed(broken)).toContainEqual(expect.stringContaining('unknown ingredient "nincs-ilyen"'));
  });
});
