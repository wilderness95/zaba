import { RuleBasedPlanner } from '../RuleBasedPlanner';
import { lot, seedInput } from './fixtures';

const planner = new RuleBasedPlanner();

describe('RuleBasedPlanner', () => {
  it('plans every slot of a 7-day period', () => {
    const result = planner.plan(seedInput());
    expect(result.meals).toHaveLength(14);
    expect(new Set(result.meals.map((m) => m.date)).size).toBe(7);
  });

  it('uses a sour cream that expires soon', () => {
    const result = planner.plan(seedInput({ pantry: [lot('tejfol', 330, 'g', '2026-12-15')] }));
    const usedFromPantry = result.meals
      .filter((m) => m.dayIndex <= 1)
      .flatMap((m) => m.ingredients)
      .filter((i) => i.ingredientId === 'tejfol' && i.source === 'pantry')
      .reduce((sum, i) => sum + i.qty, 0);
    expect(usedFromPantry).toBeGreaterThan(300);
    expect(result.summary.waste.filter((w) => w.ingredientId === 'tejfol' && w.reason === 'expires')).toHaveLength(0);
  });

  it('never uses an excluded ingredient', () => {
    const result = planner.plan(seedInput({ settings: { excludedIngredients: ['tejfol', 'kolbasz'] } }));
    const used = result.meals.flatMap((m) => m.ingredients.map((i) => i.ingredientId));
    expect(used).not.toContain('tejfol');
    expect(used).not.toContain('kolbasz');
    expect(result.meals.map((m) => m.recipeId)).not.toContain('rakott-krumpli');
  });

  it('never plans a disliked recipe and plans favourites more often', () => {
    const base = planner.plan(seedInput());
    const top = base.meals.find((m) => !m.isLeftover)!.recipeId;
    const disliked = planner.plan(seedInput({ settings: { dislikedRecipes: [top] } }));
    expect(disliked.meals.map((m) => m.recipeId)).not.toContain(top);

    // Favourites outweigh some extra cost, not everything: most of them should make it into the plan.
    const unused = seedInput()
      .recipes.filter((r) => r.mealTypes.includes('dinner') && !base.meals.some((m) => m.recipeId === r.id) && r.activeMinutes <= 60)
      .slice(0, 4);
    const hits = unused.filter((r) =>
      planner.plan(seedInput({ settings: { favoriteRecipes: [r.id] } })).meals.some((m) => m.recipeId === r.id),
    );
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });

  it('rounds purchases up to whole packages of the favorite product', () => {
    const result = planner.plan(seedInput());
    for (const line of result.shopping.filter((s) => s.productId)) {
      expect(Number.isInteger(line.packages)).toBe(true);
      expect(line.qty).toBeCloseTo(line.packages * line.packageQty!);
    }
    const tortilla = result.shopping.find((s) => s.ingredientId === 'tortilla');
    if (tortilla) expect(tortilla.productId).toBe('p-tortilla-6');
  });

  it('eats planned leftovers on a later main meal', () => {
    const result = planner.plan(seedInput());
    for (const m of result.meals.filter((x) => x.isLeftover)) {
      const source = result.meals.find((x) => x.key === m.leftoverOfKey);
      expect(source?.makesLeftover).toBe(true);
      expect(source!.recipeId).toBe(m.recipeId);
      expect(m.dayIndex * 10 + ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(m.mealType)).toBeGreaterThan(
        source!.dayIndex * 10 + ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(source!.mealType),
      );
    }
  });

  it('counts a child as half a portion', () => {
    const result = planner.plan(seedInput({ settings: { adults: 2, children: 1 }, days: 2 }));
    for (const m of result.meals) expect(m.servings).toBe(2.5);
  });

  it('keeps the daily active cooking time within the limit', () => {
    const result = planner.plan(seedInput({ settings: { cookingMinutesMax: 45 } }));
    for (let d = 0; d < 7; d++) {
      const minutes = result.meals.filter((m) => m.dayIndex === d).reduce((sum, m) => sum + m.activeMinutes, 0);
      expect(minutes).toBeLessThanOrEqual(45);
    }
  });

  it('only uses vegetarian recipes for a vegetarian household', () => {
    const input = seedInput({ settings: { diets: ['vegetarian'], mealTypes: ['breakfast', 'lunch'] }, days: 3 });
    const vegetarian = new Set(input.recipes.filter((r) => r.dietFlags.includes('vegetarian')).map((r) => r.id));
    const result = planner.plan(input);
    expect(result.meals.length).toBeGreaterThan(0);
    for (const m of result.meals) expect(vegetarian.has(m.recipeId)).toBe(true);
  });

  it('keeps fixed meals in their slot', () => {
    const input = seedInput({ days: 3 });
    input.fixedMeals = [{ date: '2026-12-15', mealType: 'dinner', recipeId: 'bolognai', cookServings: 2 }];
    const result = planner.plan(input);
    expect(result.meals.find((m) => m.date === '2026-12-15' && m.mealType === 'dinner')?.recipeId).toBe('bolognai');
  });

  it('warns about expired pantry items and skips them', () => {
    const result = planner.plan(seedInput({ pantry: [lot('tejfol', 330, 'g', '2026-12-10')], days: 2 }));
    expect(result.summary.warnings.join(' ')).toContain('Lejárt');
  });

  it('flags calorie deviation beyond the tolerance', () => {
    const result = planner.plan(seedInput({ settings: { kcalTarget: 800 }, days: 2 }));
    expect(result.summary.kcalTargetPerDay).toBeCloseTo(800 * 0.65);
    expect(result.summary.warnings.some((w) => w.includes('kcal'))).toBe(true);
  });

  it('is deterministic', () => {
    const input = seedInput({ pantry: [lot('csirkemell', 500, 'g', '2026-12-16')] });
    input.timeBudgetMs = 10_000;
    const a = planner.plan(input);
    const b = planner.plan(input);
    expect(a.meals.map((m) => m.recipeId)).toEqual(b.meals.map((m) => m.recipeId));
  });
});

describe('replanning inputs', () => {
  it('leaves blocked slots empty without penalty', () => {
    const input = seedInput({ days: 2 });
    input.blockedSlots = [{ date: '2026-12-14', mealType: 'lunch' }];
    const result = planner.plan(input);
    expect(result.meals.find((m) => m.date === '2026-12-14' && m.mealType === 'lunch')).toBeUndefined();
    expect(result.meals).toHaveLength(3);
    expect(result.summary.warnings.join(' ')).not.toContain('nem találtam');
  });

  it('eats leftovers that are already in the fridge', () => {
    const input = seedInput({ days: 2 });
    input.dishes = [
      { sourceId: 'abc', recipeId: 'bolognai', servings: 2, expiresOn: '2026-12-15', kcalPerPortion: 700, costPerPortion: 600 },
    ];
    const result = planner.plan(input);
    const leftover = result.meals.find((m) => m.isLeftover);
    expect(leftover?.leftoverOfKey).toBe('ext:abc');
    expect(leftover?.recipeId).toBe('bolognai');
  });
});
