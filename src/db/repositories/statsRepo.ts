import { count } from 'drizzle-orm';

import type { Db } from '../client';
import { ingredients, pantryItems, products, recipes } from '../schema';

export interface DbStats {
  ingredients: number;
  recipes: number;
  products: number;
  pantryItems: number;
}

export function getDbStats(db: Db): DbStats {
  const n = (table: typeof ingredients | typeof recipes | typeof products | typeof pantryItems) =>
    db.select({ c: count() }).from(table).get()?.c ?? 0;
  return {
    ingredients: n(ingredients),
    recipes: n(recipes),
    products: n(products),
    pantryItems: n(pantryItems),
  };
}
