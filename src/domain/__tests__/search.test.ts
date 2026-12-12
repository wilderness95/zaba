import { normalizeText, searchIngredients } from '../search';

const items = [
  { id: 'tejfol', name: 'Tejföl 20%', aliases: ['tejfölt'] },
  { id: 'tej', name: 'Tej 2,8%', aliases: ['tejet'] },
  { id: 'burgonya', name: 'Burgonya', aliases: ['krumpli'] },
  { id: 'paprika', name: 'Kaliforniai paprika', aliases: ['paprika'] },
  { id: 'pirospaprika', name: 'Pirospaprika (őrölt)', aliases: ['fűszerpaprika'] },
];

describe('search', () => {
  it('normalizes accents', () => expect(normalizeText('  Tejföl  ŐRÖLT ')).toBe('tejfol orolt'));
  it('finds by alias', () => expect(searchIngredients(items, 'krumpli')[0]?.id).toBe('burgonya'));
  it('is accent-insensitive', () => expect(searchIngredients(items, 'tejfol')[0]?.id).toBe('tejfol'));
  it('ranks exact alias before substring', () => {
    expect(searchIngredients(items, 'paprika').map((i) => i.id)).toEqual(['paprika', 'pirospaprika']);
  });
  it('returns nothing for empty query', () => expect(searchIngredients(items, ' ')).toEqual([]));
});
