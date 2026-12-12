import { addDays, diffDays } from '../dates';
import type { Unit } from '../types';
import { EPS, MEAL_KCAL_SHARE, type PlannerContext, type Slot } from './context';
import type { PlannedMealResult, PlannerRecipe, PlannerRecipeLine, UsedIngredient, WasteLine } from './types';

/** What happens in one slot. */
export type Choice =
  | { kind: 'cook'; recipeId: string; cookServings: number }
  | { kind: 'leftover' }
  | { kind: 'skip' }
  /** Slot already taken outside the planner (cooked/skipped meal). */
  | { kind: 'blocked' };

export interface Lot {
  ingredientId: string;
  qty: number;
  /** Last usable day index (inclusive), or null when it does not spoil. */
  expiresDay: number | null;
  opened: boolean;
  /** Level-tracked staple (spices): never runs out while marked as available. */
  infinite: boolean;
  source: 'pantry' | 'purchase';
}

export interface Dish {
  key: string;
  recipeId: string;
  servings: number;
  expiresDay: number;
  kcalPerPortion: number | null;
  costPerPortion: number;
}

export interface PurchaseEvent {
  ingredientId: string;
  productId: string | null;
  packages: number;
  packageQty: number | null;
  qty: number;
  costHuf: number;
  shopDay: number;
}

export interface State {
  currentDay: number;
  lots: Lot[];
  dishes: Dish[];
  meals: PlannedMealResult[];
  purchases: PurchaseEvent[];
  waste: WasteLine[];
  dayMinutes: number[];
  choices: Choice[];
  /** Running score of the decisions so far (lower is better). */
  score: number;
  /** Search-only heuristic adjustments (not part of the final score). */
  heuristic: number;
}

export function initialState(ctx: PlannerContext): { state: State; warnings: string[] } {
  const warnings: string[] = [];
  const lots: Lot[] = [];
  for (const p of ctx.input.pantry) {
    const ing = ctx.ingredientById.get(p.ingredientId);
    if (!ing) continue;
    if (p.level === 'out') continue;
    const expiresDay = p.expiresOn ? diffDays(ctx.input.startDate, p.expiresOn) : null;
    if (expiresDay !== null && expiresDay < 0) {
      warnings.push(`Lejárt, nem tervezek vele: ${ing.name}`);
      continue;
    }
    if (p.level === 'ok' || p.level === 'low') {
      lots.push({ ingredientId: ing.id, qty: Infinity, expiresDay, opened: p.opened, infinite: true, source: 'pantry' });
      continue;
    }
    const qty = ctx.toDefaultUnit(ing.id, p.qty, p.unit);
    if (qty === null) {
      warnings.push(`Nem tudom átváltani a mennyiséget: ${ing.name} (${p.unit})`);
      continue;
    }
    if (qty <= EPS) continue;
    lots.push({ ingredientId: ing.id, qty, expiresDay, opened: p.opened, infinite: false, source: 'pantry' });
  }
  const dishes: Dish[] = [];
  for (const d of ctx.input.dishes ?? []) {
    const expiresDay = diffDays(ctx.input.startDate, d.expiresOn);
    if (expiresDay < 0 || d.servings <= EPS) continue;
    dishes.push({
      key: `ext:${d.sourceId}`,
      recipeId: d.recipeId,
      servings: d.servings,
      expiresDay,
      kcalPerPortion: d.kcalPerPortion,
      costPerPortion: d.costPerPortion,
    });
  }
  return {
    state: {
      currentDay: 0,
      lots,
      dishes,
      meals: [],
      purchases: [],
      waste: [],
      dayMinutes: new Array(ctx.days).fill(0),
      choices: [],
      score: 0,
      heuristic: 0,
    },
    warnings,
  };
}

function cloneState(s: State): State {
  return {
    currentDay: s.currentDay,
    lots: s.lots.map((l) => ({ ...l })),
    dishes: s.dishes.map((d) => ({ ...d })),
    meals: s.meals.slice(),
    purchases: s.purchases.slice(),
    waste: s.waste.slice(),
    dayMinutes: s.dayMinutes.slice(),
    choices: s.choices.slice(),
    score: s.score,
    heuristic: s.heuristic,
  };
}

const isUsable = (lot: Lot, day: number) => lot.expiresDay === null || lot.expiresDay >= day;

/** Moves time forward, turning expired lots and dishes into waste. */
function advanceTo(ctx: PlannerContext, s: State, day: number) {
  for (let d = s.currentDay + 1; d <= day; d++) {
    s.lots = s.lots.filter((lot) => {
      if (lot.expiresDay === null || lot.expiresDay >= d) return true;
      const ing = ctx.ingredientById.get(lot.ingredientId)!;
      if (!lot.infinite && !ing.isStaple && lot.qty > EPS) {
        const value = lot.qty * ctx.priceOf(lot.ingredientId);
        s.waste.push({
          ingredientId: lot.ingredientId,
          recipeId: null,
          qty: lot.qty,
          unit: ing.defaultUnit,
          valueHuf: value,
          reason: 'expires',
          date: addDays(ctx.input.startDate, lot.expiresDay),
        });
        s.score += ctx.weights.waste * value;
      }
      return false;
    });
    s.dishes = s.dishes.filter((dish) => {
      if (dish.expiresDay >= d) return true;
      const value = dish.servings * dish.costPerPortion;
      s.waste.push({
        ingredientId: null,
        recipeId: dish.recipeId,
        qty: dish.servings,
        unit: 'adag',
        valueHuf: value,
        reason: 'leftover_dish',
        date: addDays(ctx.input.startDate, dish.expiresDay),
      });
      s.score += ctx.weights.waste * value;
      return false;
    });
  }
  s.currentDay = Math.max(s.currentDay, day);
}

function availableQty(s: State, ingredientId: string, day: number): number {
  let total = 0;
  for (const lot of s.lots) {
    if (lot.ingredientId === ingredientId && isUsable(lot, day)) total += lot.qty;
  }
  return total;
}

function earliestExpiry(s: State, ingredientId: string, day: number): number {
  let best = Infinity;
  for (const lot of s.lots) {
    if (lot.ingredientId === ingredientId && isUsable(lot, day) && lot.expiresDay !== null) {
      best = Math.min(best, lot.expiresDay);
    }
  }
  return best;
}

/** Takes up to `need` from usable lots, soonest-expiring first. Returns the amount taken. */
function takeFromLots(ctx: PlannerContext, s: State, ingredientId: string, need: number, day: number): number {
  const ing = ctx.ingredientById.get(ingredientId)!;
  const usable = s.lots
    .filter((l) => l.ingredientId === ingredientId && isUsable(l, day))
    .sort((a, b) => (a.expiresDay ?? Infinity) - (b.expiresDay ?? Infinity));
  let taken = 0;
  for (const lot of usable) {
    if (taken >= need - EPS) break;
    if (lot.infinite) return need;
    const take = Math.min(lot.qty, need - taken);
    lot.qty -= take;
    taken += take;
    // Urgency heuristic: reward using food that is about to spoil.
    if (lot.source === 'pantry' && lot.expiresDay !== null && lot.expiresDay - day <= 2) {
      s.heuristic -= ctx.weights.urgencyBonus * take * ctx.priceOf(ingredientId);
    }
    if (lot.qty > EPS && !lot.opened) {
      lot.opened = true;
      if (ing.shelfLifeOpenedDays != null) {
        const openedUntil = day + ing.shelfLifeOpenedDays;
        lot.expiresDay = lot.expiresDay === null ? openedUntil : Math.min(lot.expiresDay, openedUntil);
      }
    }
  }
  s.lots = s.lots.filter((l) => l.infinite || l.qty > EPS);
  return taken;
}

/** Buys enough packages to cover `need`, uses `need` of it, keeps the rest as a lot. False if it would spoil first. */
function buy(ctx: PlannerContext, s: State, ingredientId: string, need: number, day: number): boolean {
  const ing = ctx.ingredientById.get(ingredientId)!;
  const shopDay = ctx.midShopDay !== null && day >= ctx.midShopDay ? ctx.midShopDay : 0;
  const expiresDay = ing.shelfLifeDays != null ? shopDay + ing.shelfLifeDays : null;
  if (expiresDay !== null && expiresDay < day) return false;

  const pkg = ctx.packageFor(ingredientId, need);
  let packages: number;
  let bought: number;
  let cost: number;
  if (pkg.size === null) {
    packages = 1;
    bought = need;
    cost = need * pkg.price;
  } else {
    packages = Math.max(1, Math.ceil(need / pkg.size - EPS));
    bought = packages * pkg.size;
    cost = packages * pkg.price;
  }
  s.purchases.push({
    ingredientId,
    productId: pkg.productId,
    packages,
    packageQty: pkg.size,
    qty: bought,
    costHuf: cost,
    shopDay,
  });
  s.score += ctx.weights.purchase * cost + ctx.weights.purchaseItem;

  const rest = bought - need;
  if (rest > EPS) {
    let restExpires = expiresDay;
    if (ing.shelfLifeOpenedDays != null) {
      const openedUntil = day + ing.shelfLifeOpenedDays;
      restExpires = restExpires === null ? openedUntil : Math.min(restExpires, openedUntil);
    }
    s.lots.push({ ingredientId, qty: rest, expiresDay: restExpires, opened: true, infinite: false, source: 'purchase' });
  }
  return true;
}

/** Picks the member of a substitution group to use for a line. */
function pickGroupMember(ctx: PlannerContext, s: State, line: PlannerRecipeLine, factor: number, day: number) {
  const members = (ctx.groupById.get(line.groupId!) ?? []).filter((id) => !ctx.excluded.has(id));
  const options = members
    .map((id) => {
      const need = ctx.toDefaultUnit(id, line.qty * factor, line.unit);
      return need === null ? null : { id, need, available: availableQty(s, id, day) };
    })
    .filter((o): o is { id: string; need: number; available: number } => o !== null);
  if (options.length === 0) return null;
  const covering = options.filter((o) => o.available >= o.need - EPS);
  if (covering.length > 0) {
    return covering.sort((a, b) => earliestExpiry(s, a.id, day) - earliestExpiry(s, b.id, day) || a.id.localeCompare(b.id))[0]!;
  }
  const partial = options.filter((o) => o.available > EPS);
  if (partial.length > 0) {
    return partial.sort((a, b) => b.available / b.need - a.available / a.need || a.id.localeCompare(b.id))[0]!;
  }
  if (line.optional) return null;
  // Nothing at home: buy the cheapest option.
  return options.sort((a, b) => a.need * ctx.priceOf(a.id) - b.need * ctx.priceOf(b.id) || a.id.localeCompare(b.id))[0]!;
}

/** Applies a choice to a slot. Returns the new state, or null if the choice is not feasible. */
export function applyChoice(ctx: PlannerContext, prev: State, slot: Slot, choice: Choice): State | null {
  const s = cloneState(prev);
  advanceTo(ctx, s, slot.day);
  const day = slot.day;
  const key = `m${slot.index}`;

  if (choice.kind === 'blocked') {
    s.choices.push(choice);
    return s;
  }

  if (choice.kind === 'skip') {
    s.score += ctx.weights.skip;
    s.choices.push(choice);
    return s;
  }

  if (choice.kind === 'leftover') {
    if (slot.mealType !== 'lunch' && slot.mealType !== 'dinner') return null;
    const dish = s.dishes
      .filter((d) => d.expiresDay >= day && d.servings >= ctx.portions - EPS)
      .sort((a, b) => a.expiresDay - b.expiresDay)[0];
    if (!dish) return null;
    // A leftover cooked in this same slot's day for the same meal makes no sense.
    const source = s.meals.find((m) => m.key === dish.key);
    if (source && source.dayIndex === day && source.mealType === slot.mealType) return null;
    s.score += varietyPenalty(ctx, s, dish.recipeId, day, true);
    dish.servings -= ctx.portions;
    if (dish.servings <= EPS) s.dishes = s.dishes.filter((d) => d !== dish);
    s.meals.push({
      key,
      date: slot.date,
      dayIndex: day,
      mealType: slot.mealType,
      recipeId: dish.recipeId,
      servings: ctx.portions,
      cookServings: 0,
      isLeftover: true,
      leftoverOfKey: dish.key,
      makesLeftover: false,
      ingredients: [],
      kcalPerPortion: dish.kcalPerPortion,
      costHuf: dish.costPerPortion * ctx.portions,
      activeMinutes: 0,
    });
    s.choices.push(choice);
    return s;
  }

  const recipe = ctx.recipeById.get(choice.recipeId);
  if (!recipe) return null;
  if (!recipe.mealTypes.includes(slot.mealType)) return null;
  if (s.dayMinutes[day]! + recipe.activeMinutes > ctx.input.settings.cookingMinutesMax) return null;
  const cookServings = Math.max(choice.cookServings, ctx.portions);
  const makesLeftover = cookServings > ctx.portions + EPS;
  if (makesLeftover && (!recipe.leftoverFriendly || !ctx.input.settings.allowLeftovers)) return null;

  const used = cookRecipe(ctx, s, recipe, cookServings, day);
  if (!used) return null;
  s.score += varietyPenalty(ctx, s, recipe.id, day);

  let kcalTotal = 0;
  let kcalKnown = false;
  let cost = 0;
  for (const u of used) {
    const ing = ctx.ingredientById.get(u.ingredientId)!;
    cost += u.qty * ctx.priceOf(u.ingredientId);
    const grams = ctx.gramsOf(u.ingredientId, u.qty);
    if (grams !== null && ing.kcalPer100 != null) {
      kcalTotal += (grams * ing.kcalPer100) / 100;
      kcalKnown = true;
    }
  }
  const kcalPerPortion = kcalKnown ? kcalTotal / cookServings : null;
  const costPerPortion = cost / cookServings;

  s.dayMinutes[day]! += recipe.activeMinutes;
  if (makesLeftover) {
    const keepDays = Math.min(recipe.maxLeftoverDays ?? 1, 3);
    s.dishes.push({
      key,
      recipeId: recipe.id,
      servings: cookServings - ctx.portions,
      expiresDay: day + keepDays,
      kcalPerPortion,
      costPerPortion,
    });
  }
  s.meals.push({
    key,
    date: slot.date,
    dayIndex: day,
    mealType: slot.mealType,
    recipeId: recipe.id,
    servings: ctx.portions,
    cookServings,
    isLeftover: false,
    leftoverOfKey: null,
    makesLeftover,
    ingredients: used,
    kcalPerPortion,
    costHuf: cost,
    activeMinutes: recipe.activeMinutes,
  });
  s.choices.push(choice);
  return s;
}

/** Consumes the recipe's ingredients (buying what is missing). Null if not possible. */
function cookRecipe(ctx: PlannerContext, s: State, recipe: PlannerRecipe, cookServings: number, day: number): UsedIngredient[] | null {
  const factor = cookServings / recipe.servings;
  const used: UsedIngredient[] = [];
  for (const line of recipe.lines) {
    let ingredientId: string;
    let need: number;
    if (line.groupId) {
      const pick = pickGroupMember(ctx, s, line, factor, day);
      if (!pick) {
        if (line.optional) continue;
        return null;
      }
      ingredientId = pick.id;
      need = pick.need;
    } else {
      ingredientId = line.ingredientId!;
      if (ctx.excluded.has(ingredientId)) {
        if (line.optional) continue;
        return null;
      }
      const converted = ctx.toDefaultUnit(ingredientId, line.qty * factor, line.unit);
      if (converted === null) {
        if (line.optional) continue;
        return null;
      }
      need = converted;
    }
    const unit: Unit = ctx.ingredientById.get(ingredientId)!.defaultUnit;

    if (line.optional) {
      const take = Math.min(need, availableQty(s, ingredientId, day));
      if (take <= EPS) continue;
      const got = takeFromLots(ctx, s, ingredientId, take, day);
      if (got > EPS) used.push({ ingredientId, qty: got, unit, source: 'pantry' });
      continue;
    }

    const got = takeFromLots(ctx, s, ingredientId, need, day);
    if (got > EPS) used.push({ ingredientId, qty: got, unit, source: 'pantry' });
    const missing = need - got;
    if (missing > EPS) {
      if (!buy(ctx, s, ingredientId, missing, day)) return null;
      used.push({ ingredientId, qty: missing, unit, source: 'purchase' });
    }
  }
  return used;
}

/** Penalty for repeating a recipe (same day, consecutive days, more than twice per plan). */
function varietyPenalty(ctx: PlannerContext, s: State, recipeId: string, day: number, leftover = false): number {
  let penalty = 0;
  let count = 0;
  let sameDay = false;
  let previousDay = false;
  for (const m of s.meals) {
    if (m.recipeId !== recipeId) continue;
    // Eating the same dish twice a day is monotonous, whether cooked or leftover.
    if (m.dayIndex === day) sameDay = true;
    if (m.isLeftover) continue;
    count++;
    if (m.dayIndex === day - 1) previousDay = true;
  }
  if (sameDay) penalty += ctx.weights.repeatSameDay;
  if (leftover) return penalty;
  if (previousDay) penalty += ctx.weights.repeatConsecutive;
  if (count >= 2) penalty += ctx.weights.repeatExtra;
  // A liked dish is worth some extra cost, but never beats the variety rules.
  if (ctx.favorites.has(recipeId) && count === 0) penalty -= ctx.weights.favorite;
  return penalty;
}

/** Value of lots that will expire before the end of the plan (search heuristic). */
export function riskOf(ctx: PlannerContext, s: State): number {
  let risk = 0;
  for (const lot of s.lots) {
    if (lot.infinite || lot.expiresDay === null || lot.expiresDay >= ctx.days) continue;
    if (ctx.ingredientById.get(lot.ingredientId)!.isStaple) continue;
    risk += lot.qty * ctx.priceOf(lot.ingredientId);
  }
  for (const d of s.dishes) risk += d.servings * d.costPerPortion;
  return risk;
}

/** Score used to rank partial plans during the search. */
export function searchScore(ctx: PlannerContext, s: State): number {
  return s.score + s.heuristic + ctx.weights.risk * riskOf(ctx, s);
}

export interface FinalEvaluation {
  state: State;
  score: number;
  warnings: string[];
  kcalPerAdultByDay: (number | null)[];
  kcalTargetPerDay: number | null;
  totalCostHuf: number;
  budgetHuf: number | null;
}

/** Closes the plan: end-of-plan waste, budget, calories and variety. */
export function finalize(ctx: PlannerContext, prev: State): FinalEvaluation {
  const s = cloneState(prev);
  advanceTo(ctx, s, ctx.days - 1);
  const settings = ctx.input.settings;
  const warnings: string[] = [];
  const lastDay = ctx.days - 1;
  const endDate = addDays(ctx.input.startDate, lastDay);

  // Food still in stock at the end that will spoil soon counts as (partial) waste.
  for (const lot of s.lots) {
    const ing = ctx.ingredientById.get(lot.ingredientId)!;
    if (lot.infinite || ing.isStaple || lot.qty <= EPS) continue;
    const daysLeft = lot.expiresDay === null ? Infinity : lot.expiresDay - lastDay;
    const factor = daysLeft <= 2 ? 1 : daysLeft <= 7 ? 0.5 : 0;
    if (factor === 0) continue;
    const value = lot.qty * ctx.priceOf(lot.ingredientId) * factor;
    s.waste.push({
      ingredientId: lot.ingredientId,
      recipeId: null,
      qty: lot.qty,
      unit: ing.defaultUnit,
      valueHuf: value,
      reason: 'left_at_end',
      date: endDate,
    });
    s.score += ctx.weights.waste * value;
  }
  for (const dish of s.dishes) {
    const value = dish.servings * dish.costPerPortion;
    s.waste.push({
      ingredientId: null,
      recipeId: dish.recipeId,
      qty: dish.servings,
      unit: 'adag',
      valueHuf: value,
      reason: 'leftover_dish',
      date: endDate,
    });
    s.score += ctx.weights.waste * value;
  }

  // Budget.
  const totalCostHuf = s.purchases.reduce((sum, p) => sum + p.costHuf, 0);
  const budgetHuf = settings.weeklyBudgetHuf !== null ? (settings.weeklyBudgetHuf * ctx.days) / 7 : null;
  if (budgetHuf !== null && totalCostHuf > budgetHuf) {
    s.score += ctx.weights.budget * (totalCostHuf - budgetHuf);
    warnings.push(`A becsült költség (${Math.round(totalCostHuf)} Ft) meghaladja a keretet (${Math.round(budgetHuf)} Ft).`);
  }

  // Calories per adult portion per day.
  const kcalPerAdultByDay: (number | null)[] = [];
  for (let d = 0; d < ctx.days; d++) {
    const meals = s.meals.filter((m) => m.dayIndex === d);
    const known = meals.filter((m) => m.kcalPerPortion !== null);
    kcalPerAdultByDay.push(known.length === 0 ? null : known.reduce((sum, m) => sum + m.kcalPerPortion!, 0));
  }
  const share = settings.mealTypes.reduce((sum, m) => sum + MEAL_KCAL_SHARE[m], 0);
  const kcalTargetPerDay = settings.kcalTarget !== null ? settings.kcalTarget * Math.min(1, share) : null;
  if (kcalTargetPerDay !== null) {
    kcalPerAdultByDay.forEach((kcal, d) => {
      if (kcal === null) return;
      const deviation = Math.abs(kcal - kcalTargetPerDay) - settings.kcalTolerance;
      if (deviation > 0) {
        s.score += ctx.weights.kcal * deviation;
        warnings.push(
          `${addDays(ctx.input.startDate, d).slice(5).replace('-', '.')}.: kb. ${Math.round(kcal)} kcal/fő ` +
            `(cél: ${Math.round(kcalTargetPerDay)} ± ${settings.kcalTolerance}).`,
        );
      }
    });
  }

  const skipped = s.choices.filter((c) => c.kind === 'skip').length;
  if (skipped > 0) warnings.push(`${skipped} étkezéshez nem találtam megfelelő receptet.`);

  return { state: s, score: s.score, warnings, kcalPerAdultByDay, kcalTargetPerDay, totalCostHuf, budgetHuf };
}
