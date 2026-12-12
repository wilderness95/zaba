import { eq, inArray } from 'drizzle-orm';

import type { Db } from '@/db/client';
import {
  foodLog,
  ingredients,
  mealPlans,
  pantryItems,
  plannedMeals,
  products,
  recipeIngredients,
  recipes,
  settings,
  shoppingItems,
} from '@/db/schema';

export const BACKUP_FORMAT = 'zaba-backup';
export const BACKUP_VERSION = 1;

/** Everything the household entered. Seed data is not included: it comes with the app. */
export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: {
    settings: (typeof settings.$inferSelect)[];
    ingredients: (typeof ingredients.$inferSelect)[];
    products: (typeof products.$inferSelect)[];
    recipes: (typeof recipes.$inferSelect)[];
    recipeIngredients: (typeof recipeIngredients.$inferSelect)[];
    pantry: (typeof pantryItems.$inferSelect)[];
    plans: (typeof mealPlans.$inferSelect)[];
    meals: (typeof plannedMeals.$inferSelect)[];
    shopping: (typeof shoppingItems.$inferSelect)[];
    foodLog: (typeof foodLog.$inferSelect)[];
  };
}

export function createBackup(db: Db): Backup {
  const userRecipes = db.select().from(recipes).where(eq(recipes.source, 'user')).all();
  const ids = userRecipes.map((r) => r.id);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: db.select().from(settings).all(),
      ingredients: db.select().from(ingredients).where(eq(ingredients.source, 'user')).all(),
      products: db.select().from(products).where(eq(products.source, 'user')).all(),
      recipes: userRecipes,
      recipeIngredients: ids.length ? db.select().from(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)).all() : [],
      pantry: db.select().from(pantryItems).all(),
      plans: db.select().from(mealPlans).all(),
      meals: db.select().from(plannedMeals).all(),
      shopping: db.select().from(shoppingItems).all(),
      foodLog: db.select().from(foodLog).all(),
    },
  };
}

export interface BackupSummary {
  exportedAt: string;
  pantry: number;
  recipes: number;
  plans: number;
}

/** Parses and checks a backup file; throws a Hungarian message if it is not one. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Ez nem olvasható mentésfájl (hibás JSON).');
  }
  const b = raw as Partial<Backup>;
  if (!b || b.format !== BACKUP_FORMAT || !b.data) throw new Error('Ez nem Zaba mentésfájl.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    throw new Error('Ezt a mentést az app újabb verziója készítette. Frissítsd az appot.');
  }
  const keys: (keyof Backup['data'])[] = ['settings', 'ingredients', 'products', 'recipes', 'recipeIngredients', 'pantry', 'plans', 'meals', 'shopping', 'foodLog'];
  for (const k of keys) {
    if (!Array.isArray(b.data[k])) throw new Error(`Hiányos mentésfájl (${k}).`);
  }
  return b as Backup;
}

export function summarizeBackup(b: Backup): BackupSummary {
  return { exportedAt: b.exportedAt, pantry: b.data.pantry.length, recipes: b.data.recipes.length, plans: b.data.plans.length };
}

const CHUNK = 20;
function insertChunked<T>(rows: T[], insert: (chunk: T[]) => void) {
  for (let i = 0; i < rows.length; i += CHUNK) insert(rows.slice(i, i + CHUNK));
}

/**
 * Replaces the household's data with the backup. Seed rows stay; user-made ingredients, products
 * and recipes are replaced by the ones in the file.
 */
export function restoreBackup(db: Db, b: Backup): void {
  const d = b.data;
  db.transaction((tx) => {
    tx.delete(shoppingItems).run();
    tx.delete(plannedMeals).run();
    tx.delete(mealPlans).run();
    tx.delete(pantryItems).run();
    tx.delete(foodLog).run();
    tx.delete(recipes).where(eq(recipes.source, 'user')).run();
    tx.delete(products).where(eq(products.source, 'user')).run();
    tx.delete(ingredients).where(eq(ingredients.source, 'user')).run();
    tx.delete(settings).run();

    // A user row may share its id with a seed row (an edited copy): the backup's version wins.
    for (const row of d.ingredients) tx.insert(ingredients).values(row).onConflictDoUpdate({ target: ingredients.id, set: row }).run();
    for (const row of d.products) tx.insert(products).values(row).onConflictDoUpdate({ target: products.id, set: row }).run();
    for (const row of d.recipes) {
      tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, row.id)).run();
      tx.insert(recipes).values(row).onConflictDoUpdate({ target: recipes.id, set: row }).run();
    }
    insertChunked(d.recipeIngredients, (c) => tx.insert(recipeIngredients).values(c).run());
    insertChunked(d.settings, (c) => tx.insert(settings).values(c).run());
    insertChunked(d.pantry, (c) => tx.insert(pantryItems).values(c).run());
    insertChunked(d.plans, (c) => tx.insert(mealPlans).values(c).run());
    insertChunked(d.meals, (c) => tx.insert(plannedMeals).values(c).run());
    insertChunked(d.shopping, (c) => tx.insert(shoppingItems).values(c).run());
    insertChunked(d.foodLog, (c) => tx.insert(foodLog).values(c).run());
  });
}
