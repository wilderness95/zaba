import { and, eq, gte } from 'drizzle-orm';

import type { Db } from '@/db/client';
import { newId } from '@/db/ids';
import { foodLog, ingredients, pantryItems } from '@/db/schema';
import { addDays } from '@/domain/dates';
import { effectiveExpiry } from '@/domain/expiry';
import type { Unit } from '@/domain/types';
import { convertQty } from '@/domain/units';

/** A transaction handle or the database itself. */
type Tx = Pick<Db, 'select' | 'insert' | 'update' | 'delete'>;

/** Used within this many days of its expiry counts as rescued from the bin. */
export const RESCUE_DAYS = 2;

export function isRescue(expiry: string | null, today: string): boolean {
  return expiry !== null && expiry >= today && expiry <= addDays(today, RESCUE_DAYS);
}

/** Records used or wasted food (in any unit); the value comes from the ingredient's average price. */
export function logFood(
  tx: Tx,
  entry: { kind: 'used' | 'wasted'; ingredientId: string; qty: number; unit: Unit; date: string; rescued?: boolean },
): void {
  const ing = tx.select().from(ingredients).where(eq(ingredients.id, entry.ingredientId)).get();
  if (!ing || entry.qty <= 0) return;
  const qty = convertQty(entry.qty, entry.unit, ing.defaultUnit, ing) ?? entry.qty;
  tx.insert(foodLog)
    .values({
      id: newId(),
      date: entry.date,
      kind: entry.kind,
      ingredientId: entry.ingredientId,
      qty,
      valueHuf: Math.round((ing.avgPriceHufPerUnit ?? 0) * qty),
      rescued: entry.kind === 'used' && Boolean(entry.rescued),
    })
    .run();
}

/** "Kidobtam": logs the item as wasted and removes it. */
export function discardPantryItem(db: Db, id: string, today: string): void {
  db.transaction((tx) => {
    const item = tx.select().from(pantryItems).where(eq(pantryItems.id, id)).get();
    if (!item) return;
    if (!item.level) logFood(tx, { kind: 'wasted', ingredientId: item.ingredientId, qty: item.qty, unit: item.unit, date: today });
    tx.delete(pantryItems).where(eq(pantryItems.id, id)).run();
  });
}

/** "Elfogyott" / "Felét felhasználtam": logs the used part, removes or reduces the item. */
export function consumePantryItem(db: Db, id: string, fraction: number, today: string): void {
  db.transaction((tx) => {
    const item = tx.select().from(pantryItems).where(eq(pantryItems.id, id)).get();
    if (!item) return;
    if (!item.level) {
      const shelf = tx.select({ d: ingredients.shelfLifeOpenedDays }).from(ingredients).where(eq(ingredients.id, item.ingredientId)).get();
      const used = item.qty * fraction;
      logFood(tx, {
        kind: 'used',
        ingredientId: item.ingredientId,
        qty: used,
        unit: item.unit,
        date: today,
        rescued: isRescue(effectiveExpiry(item, shelf?.d ?? null), today),
      });
    }
    if (fraction >= 1 || item.level) {
      tx.delete(pantryItems).where(eq(pantryItems.id, id)).run();
    } else {
      tx.update(pantryItems)
        .set({ qty: Math.round(item.qty * (1 - fraction) * 100) / 100, openedAt: item.openedAt ?? today })
        .where(eq(pantryItems.id, id))
        .run();
    }
  });
}

export interface FoodStats {
  usedHuf: number;
  rescuedHuf: number;
  rescuedCount: number;
  wastedHuf: number;
  wastedCount: number;
  /** Share of food value used rather than thrown away (null without data). */
  usedShare: number | null;
  topWasted: { ingredientId: string; name: string; valueHuf: number }[];
}

export function foodStats(db: Db, since: string): FoodStats {
  const rows = db
    .select({ log: foodLog, name: ingredients.name })
    .from(foodLog)
    .innerJoin(ingredients, eq(foodLog.ingredientId, ingredients.id))
    .where(and(gte(foodLog.date, since)))
    .all();
  let usedHuf = 0;
  let rescuedHuf = 0;
  let rescuedCount = 0;
  let wastedHuf = 0;
  let wastedCount = 0;
  const wastedBy = new Map<string, { ingredientId: string; name: string; valueHuf: number }>();
  for (const { log, name } of rows) {
    if (log.kind === 'used') {
      usedHuf += log.valueHuf;
      if (log.rescued) {
        rescuedHuf += log.valueHuf;
        rescuedCount++;
      }
    } else {
      wastedHuf += log.valueHuf;
      wastedCount++;
      const w = wastedBy.get(log.ingredientId) ?? { ingredientId: log.ingredientId, name, valueHuf: 0 };
      w.valueHuf += log.valueHuf;
      wastedBy.set(log.ingredientId, w);
    }
  }
  const total = usedHuf + wastedHuf;
  return {
    usedHuf,
    rescuedHuf,
    rescuedCount,
    wastedHuf,
    wastedCount,
    usedShare: total > 0 ? usedHuf / total : null,
    topWasted: [...wastedBy.values()].sort((a, b) => b.valueHuf - a.valueHuf).slice(0, 3),
  };
}
