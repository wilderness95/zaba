import { householdKcalTarget, portionsPerMeal } from '../portions';
import { DEFAULT_SETTINGS, validateSettings, withDefaults } from '../settings';

describe('settings', () => {
  it('defaults are valid', () => expect(validateSettings(DEFAULT_SETTINGS)).toEqual({}));

  it('fills missing keys from defaults', () => {
    const s = withDefaults({ adults: 3 });
    expect(s.adults).toBe(3);
    expect(s.defaultPlanDays).toBe(7);
  });

  it('rejects inconsistent values', () => {
    const e = validateSettings({
      ...DEFAULT_SETTINGS,
      adults: 0,
      children: 0,
      mealTypes: [],
      cookingMinutesMin: 90,
      cookingMinutesMax: 60,
      defaultPlanDays: 1,
      kcalTarget: 100,
    });
    expect(Object.keys(e).sort()).toEqual(
      ['adults', 'cookingMinutesMin', 'defaultPlanDays', 'kcalTarget', 'mealTypes'].sort(),
    );
  });
});

describe('portions', () => {
  it('counts a child as half a portion by default', () => {
    expect(portionsPerMeal({ adults: 2, children: 2, childPortionRatio: 0.5 })).toBe(3);
  });
  it('scales the kcal target to the household', () => {
    expect(householdKcalTarget({ adults: 2, children: 1, childPortionRatio: 0.5, kcalTarget: 2000 })).toBe(5000);
    expect(householdKcalTarget({ adults: 2, children: 1, childPortionRatio: 0.5, kcalTarget: null })).toBeNull();
  });
});
