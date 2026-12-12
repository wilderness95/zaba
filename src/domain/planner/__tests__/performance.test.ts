import { RuleBasedPlanner } from '../RuleBasedPlanner';
import { lot, seedInput } from './fixtures';

it('plans 7 days with 80 recipes within ~2 seconds', () => {
  const input = seedInput({
    settings: { mealTypes: ['breakfast', 'lunch', 'dinner'] },
    pantry: [lot('tejfol', 330, 'g', '2026-12-16'), lot('csirkemell', 500, 'g', '2026-12-15'), lot('burgonya', 2000, 'g')],
  });
  // 10 variants of every seed recipe -> 80 recipes.
  input.recipes = Array.from({ length: 10 }, (_, i) => input.recipes.map((r) => ({ ...r, id: `${r.id}-${i}` }))).flat();
  input.timeBudgetMs = 1200;
  const t0 = Date.now();
  const result = new RuleBasedPlanner().plan(input);
  const elapsed = Date.now() - t0;
  expect(result.meals).toHaveLength(21);
  expect(elapsed).toBeLessThan(2500);
});
