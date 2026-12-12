import { BACKUP_FORMAT, parseBackup, summarizeBackup } from '../backup';

const empty = {
  settings: [],
  ingredients: [],
  products: [],
  recipes: [],
  recipeIngredients: [],
  pantry: [{ id: 'p1' }],
  plans: [],
  meals: [],
  shopping: [],
  foodLog: [],
};

describe('parseBackup', () => {
  it('accepts a valid backup', () => {
    const b = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-12T10:00:00Z', data: empty }));
    expect(summarizeBackup(b)).toEqual({ exportedAt: '2026-12-12T10:00:00Z', pantry: 1, recipes: 0, plans: 0 });
  });
  it('rejects broken JSON', () => {
    expect(() => parseBackup('{nope')).toThrow('hibás JSON');
  });
  it('rejects other files', () => {
    expect(() => parseBackup(JSON.stringify({ hello: 1 }))).toThrow('nem Zaba mentésfájl');
  });
  it('rejects backups from a newer app version', () => {
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 99, data: empty }))).toThrow('újabb verziója');
  });
  it('rejects incomplete backups', () => {
    const { foodLog: _drop, ...partial } = empty;
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: partial }))).toThrow('Hiányos');
  });
});
