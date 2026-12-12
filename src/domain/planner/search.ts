import type { PlannerContext, Slot } from './context';
import { applyChoice, finalize, initialState, searchScore, type Choice, type FinalEvaluation, type State } from './simulate';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** All choices worth trying in a slot. */
export function choicesFor(ctx: PlannerContext, slot: Slot): Choice[] {
  if (ctx.blockedSlots.has(slot.index)) return [{ kind: 'blocked' }];
  const fixed = ctx.fixedBySlot.get(slot.index);
  if (fixed) return [{ kind: 'cook', recipeId: fixed.recipeId, cookServings: fixed.cookServings }];

  const out: Choice[] = [];
  const isMain = slot.mealType === 'lunch' || slot.mealType === 'dinner';
  if (isMain && ctx.input.settings.allowLeftovers) out.push({ kind: 'leftover' });
  // A leftover only makes sense if a later main meal exists to eat it.
  const laterMainExists = ctx.slots.some(
    (s) => s.index > slot.index && (s.mealType === 'lunch' || s.mealType === 'dinner'),
  );
  for (const recipe of ctx.candidatesByMealType.get(slot.mealType) ?? []) {
    out.push({ kind: 'cook', recipeId: recipe.id, cookServings: ctx.portions });
    if (isMain && laterMainExists && recipe.leftoverFriendly && ctx.input.settings.allowLeftovers) {
      out.push({ kind: 'cook', recipeId: recipe.id, cookServings: ctx.portions * 2 });
    }
  }
  return out;
}

/** Beam search over the slots, then local improvement. */
export function search(ctx: PlannerContext): { best: FinalEvaluation; initialWarnings: string[] } {
  const { state: start, warnings: initialWarnings } = initialState(ctx);
  const width = ctx.input.beamWidth ?? 10;
  const choiceCache = ctx.slots.map((slot) => choicesFor(ctx, slot));

  let beam: State[] = [start];
  for (const slot of ctx.slots) {
    const next: { state: State; rank: number }[] = [];
    for (const state of beam) {
      let any = false;
      for (const choice of choiceCache[slot.index]!) {
        const s = applyChoice(ctx, state, slot, choice);
        if (!s) continue;
        any = true;
        next.push({ state: s, rank: searchScore(ctx, s) });
      }
      if (!any) {
        const s = applyChoice(ctx, state, slot, { kind: 'skip' })!;
        next.push({ state: s, rank: searchScore(ctx, s) });
      }
    }
    next.sort((a, b) => a.rank - b.rank);
    beam = dedupe(next).slice(0, width).map((n) => n.state);
  }

  let best = beam.map((s) => finalize(ctx, s)).sort((a, b) => a.score - b.score)[0]!;
  best = improve(ctx, best, choiceCache, ctx.input.timeBudgetMs ?? 1500);
  return { best, initialWarnings };
}

/** Removes states that made identical choices (keeps the first, best-ranked one). */
function dedupe<T extends { state: State }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = JSON.stringify(i.state.choices);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Replays a list of choices from `fromSlot`. A later choice that became infeasible (typically a
 * leftover whose dish was replaced) is repaired greedily with the best feasible choice of that
 * slot; the changed slot itself is never repaired. Returns the end state and the choices used.
 */
function replay(
  ctx: PlannerContext,
  prefix: State,
  fromSlot: number,
  choices: Choice[],
  choiceCache: Choice[][],
): { state: State; choices: Choice[] } | null {
  let s: State = prefix;
  const used = choices.slice();
  for (let i = fromSlot; i < ctx.slots.length; i++) {
    const slot = ctx.slots[i]!;
    let next = applyChoice(ctx, s, slot, used[i]!);
    if (!next && i > fromSlot) {
      let bestRank = Infinity;
      for (const alt of choiceCache[i]!) {
        const cand = applyChoice(ctx, s, slot, alt);
        if (!cand) continue;
        const rank = searchScore(ctx, cand);
        if (rank < bestRank) {
          bestRank = rank;
          next = cand;
          used[i] = alt;
        }
      }
      if (!next) {
        next = applyChoice(ctx, s, slot, { kind: 'skip' });
        used[i] = { kind: 'skip' };
      }
    }
    if (!next) return null;
    s = next;
  }
  return { state: s, choices: used };
}

function prefixStates(ctx: PlannerContext, choices: Choice[]): State[] {
  const states: State[] = [initialState(ctx).state];
  for (let i = 0; i < ctx.slots.length; i++) {
    states.push(applyChoice(ctx, states[i]!, ctx.slots[i]!, choices[i]!)!);
  }
  return states;
}

const sameChoice = (a: Choice, b: Choice) => JSON.stringify(a) === JSON.stringify(b);

/** First-improvement local search: replace one slot's choice, or swap two cooked meals. */
function improve(ctx: PlannerContext, start: FinalEvaluation, choiceCache: Choice[][], budgetMs: number): FinalEvaluation {
  const deadline = now() + budgetMs;
  let best = start;
  let choices = best.state.choices.slice();
  let prefixes = prefixStates(ctx, choices);
  let improved = true;

  const tryCandidate = (candidate: Choice[], fromSlot: number): boolean => {
    const end = replay(ctx, prefixes[fromSlot]!, fromSlot, candidate, choiceCache);
    if (!end) return false;
    const evaluation = finalize(ctx, end.state);
    if (evaluation.score < best.score - 1e-6) {
      best = evaluation;
      choices = end.choices;
      prefixes = prefixStates(ctx, choices);
      return true;
    }
    return false;
  };

  const movable = (i: number) => !ctx.fixedBySlot.has(i) && !ctx.blockedSlots.has(i);
  const isMain = (i: number) => ctx.slots[i]!.mealType === 'lunch' || ctx.slots[i]!.mealType === 'dinner';

  while (improved && now() < deadline) {
    improved = false;
    for (let i = 0; i < ctx.slots.length && now() < deadline; i++) {
      if (ctx.fixedBySlot.has(i) || ctx.blockedSlots.has(i)) continue;
      for (const alt of choiceCache[i]!) {
        if (now() >= deadline) break;
        if (sameChoice(alt, choices[i]!)) continue;
        const candidate = choices.slice();
        candidate[i] = alt;
        if (tryCandidate(candidate, i)) {
          improved = true;
          break;
        }
      }
    }
    for (let i = 0; i < ctx.slots.length && now() < deadline; i++) {
      for (let j = i + 1; j < ctx.slots.length && now() < deadline; j++) {
        if (ctx.fixedBySlot.has(i) || ctx.fixedBySlot.has(j) || ctx.blockedSlots.has(i) || ctx.blockedSlots.has(j)) continue;
        const a = choices[i]!;
        const b = choices[j]!;
        if (a.kind !== 'cook' || b.kind !== 'cook' || sameChoice(a, b)) continue;
        const candidate = choices.slice();
        candidate[i] = b;
        candidate[j] = a;
        if (tryCandidate(candidate, i)) improved = true;
      }
    }
    // Compound move: cook a double portion in slot i and eat the leftover in a later main slot j.
    // Single-slot moves cannot find these, because each half alone is worse.
    for (let i = 0; i < ctx.slots.length && now() < deadline; i++) {
      if (!movable(i) || !isMain(i)) continue;
      for (const alt of choiceCache[i]!) {
        if (now() >= deadline) break;
        if (alt.kind !== 'cook' || alt.cookServings <= ctx.portions || sameChoice(alt, choices[i]!)) continue;
        const recipe = ctx.recipeById.get(alt.recipeId);
        const maxDays = recipe?.maxLeftoverDays ?? 1;
        for (let j = i + 1; j < ctx.slots.length && now() < deadline; j++) {
          if (ctx.slots[j]!.day - ctx.slots[i]!.day > maxDays) break;
          if (!movable(j) || !isMain(j) || choices[j]!.kind === 'leftover') continue;
          const candidate = choices.slice();
          candidate[i] = alt;
          candidate[j] = { kind: 'leftover' };
          if (tryCandidate(candidate, i)) {
            improved = true;
            break;
          }
        }
      }
    }
  }
  return best;
}
