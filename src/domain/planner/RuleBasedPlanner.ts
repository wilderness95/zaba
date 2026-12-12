import { addDays } from '../dates';
import { buildContext, EPS } from './context';
import { search } from './search';
import type { MealPlanner, PlanInput, PlanResult, PurchaseLine } from './types';

/** Deterministic, rule-based planner (no AI). */
export class RuleBasedPlanner implements MealPlanner {
  plan(input: PlanInput): PlanResult {
    if (input.days < 1) throw new Error('A tervezési időszak legalább 1 nap.');
    const ctx = buildContext(input);
    const { best, initialWarnings } = search(ctx);
    const s = best.state;

    // Merge purchase events per ingredient, product and shopping day.
    const merged = new Map<string, PurchaseLine>();
    for (const p of s.purchases) {
      const ing = ctx.ingredientById.get(p.ingredientId)!;
      const key = `${p.ingredientId}|${p.productId ?? ''}|${p.shopDay}`;
      const existing = merged.get(key);
      if (existing) {
        existing.packages += p.packages;
        existing.qty += p.qty;
        existing.costHuf += p.costHuf;
      } else {
        merged.set(key, {
          ingredientId: p.ingredientId,
          productId: p.productId,
          packages: p.packages,
          packageQty: p.packageQty,
          qty: p.qty,
          unit: ing.defaultUnit,
          costHuf: p.costHuf,
          shopDate: addDays(input.startDate, p.shopDay),
          isStaple: ing.isStaple,
        });
      }
    }

    const emptySlots = ctx.slots.length - ctx.blockedSlots.size - s.meals.length;
    const warnings = [...initialWarnings, ...best.warnings];
    if (emptySlots > 0 && !warnings.some((w) => w.includes('nem találtam'))) {
      warnings.push(`${emptySlots} étkezéshez nem találtam megfelelő receptet.`);
    }
    const expiring = s.waste.filter((w) => w.reason === 'expires' && w.ingredientId);
    for (const w of expiring) {
      warnings.push(`${ctx.ingredientById.get(w.ingredientId!)!.name} lejár, mielőtt felhasználható lenne (${w.date}).`);
    }

    return {
      meals: s.meals,
      shopping: [...merged.values()].sort((a, b) => a.shopDate.localeCompare(b.shopDate) || a.ingredientId.localeCompare(b.ingredientId)),
      summary: {
        totalCostHuf: best.totalCostHuf,
        budgetHuf: best.budgetHuf,
        kcalPerAdultByDay: best.kcalPerAdultByDay,
        kcalTargetPerDay: best.kcalTargetPerDay,
        wasteValueHuf: s.waste.reduce((sum, w) => sum + w.valueHuf, 0),
        waste: s.waste,
        endStock: s.lots
          .filter((l) => !l.infinite && l.qty > EPS)
          .map((l) => ({
            ingredientId: l.ingredientId,
            qty: l.qty,
            unit: ctx.ingredientById.get(l.ingredientId)!.defaultUnit,
            expiresOn: l.expiresDay === null ? null : addDays(input.startDate, l.expiresDay),
          })),
        warnings,
      },
      score: best.score,
    };
  }
}
