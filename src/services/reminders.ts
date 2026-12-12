import type { Db } from '@/db/client';
import { listPantry } from '@/db/repositories/pantryRepo';
import { getActivePlan, listPlannedMeals } from '@/db/repositories/planRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { addDays, todayIso } from '@/domain/dates';
import { dailyDigest } from '@/domain/digest';
import { effectiveExpiry } from '@/domain/expiry';
import { MEAL_LABELS } from '@/ui/labels';
import { cancelAllScheduled, notificationsSupported, replaceScheduled } from './notify';

const DAYS_AHEAD = 7;

/** The next week's morning reminders from the current pantry and plan. */
export function upcomingReminders(db: Db, now = new Date()): { at: Date; title: string; body: string }[] {
  const settings = getSettings(db);
  const today = todayIso();
  const pantry = listPantry(db)
    .filter((p) => !p.level)
    .map((p) => ({ name: p.ingredientName, expiry: effectiveExpiry(p, p.shelfLifeOpenedDays) }));
  const plan = getActivePlan(db);
  const meals = plan ? listPlannedMeals(db, plan.id) : [];
  const out: { at: Date; title: string; body: string }[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const at = new Date(y, m - 1, d, settings.reminderHour, 0, 0);
    if (at <= now) continue;
    const digest = dailyDigest({
      date,
      pantry,
      meals: meals
        .filter((x) => x.date === date && x.status === 'planned' && !x.isLeftoverOf)
        .map((x) => ({ mealLabel: MEAL_LABELS[x.mealType], recipeName: x.recipeName })),
    });
    if (digest) out.push({ at, ...digest });
  }
  return out;
}

let running: Promise<void> | null = null;

/** Brings the scheduled reminders in line with the data; safe to call often. */
export function syncReminders(db: Db): Promise<void> {
  if (!notificationsSupported) return Promise.resolve();
  const job = (running ?? Promise.resolve()).then(async () => {
    try {
      if (getSettings(db).remindersEnabled) await replaceScheduled(upcomingReminders(db));
      else await cancelAllScheduled();
    } catch {
      // Notifications are a convenience: never let them break the app.
    }
  });
  running = job;
  return job;
}
