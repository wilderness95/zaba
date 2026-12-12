import type { Db } from '@/db/client';
import { foodLog, mealPlans, pantryItems, plannedMeals, shoppingItems } from '@/db/schema';

/**
 * Full copy of the user's changing state (plans, meals, shopping, pantry, food log). These tables are small
 * for one household, so a whole-table snapshot is the simplest reliable way to undo any action.
 */
export interface Snapshot {
  plans: (typeof mealPlans.$inferSelect)[];
  meals: (typeof plannedMeals.$inferSelect)[];
  shopping: (typeof shoppingItems.$inferSelect)[];
  pantry: (typeof pantryItems.$inferSelect)[];
  food: (typeof foodLog.$inferSelect)[];
}

export function takeSnapshot(db: Db): Snapshot {
  return {
    plans: db.select().from(mealPlans).all(),
    meals: db.select().from(plannedMeals).all(),
    shopping: db.select().from(shoppingItems).all(),
    pantry: db.select().from(pantryItems).all(),
    food: db.select().from(foodLog).all(),
  };
}

const CHUNK = 20;

function insertChunked<T>(rows: T[], insert: (chunk: T[]) => void) {
  for (let i = 0; i < rows.length; i += CHUNK) insert(rows.slice(i, i + CHUNK));
}

export function restoreSnapshot(db: Db, snap: Snapshot): void {
  db.transaction((tx) => {
    tx.delete(shoppingItems).run();
    tx.delete(plannedMeals).run();
    tx.delete(mealPlans).run();
    tx.delete(pantryItems).run();
    tx.delete(foodLog).run();
    insertChunked(snap.food, (c) => tx.insert(foodLog).values(c).run());
    insertChunked(snap.pantry, (c) => tx.insert(pantryItems).values(c).run());
    insertChunked(snap.plans, (c) => tx.insert(mealPlans).values(c).run());
    insertChunked(snap.meals, (c) => tx.insert(plannedMeals).values(c).run());
    insertChunked(snap.shopping, (c) => tx.insert(shoppingItems).values(c).run());
  });
}
