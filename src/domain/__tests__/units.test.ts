import { convertQty } from '../units';

const egg = { unitWeightG: 60, density: null };
const milk = { unitWeightG: null, density: 1.03 };

describe('convertQty', () => {
  it('keeps the same unit', () => expect(convertQty(3, 'db', 'db', egg)).toBe(3));
  it('converts pieces to grams and back', () => {
    expect(convertQty(2, 'db', 'g', egg)).toBe(120);
    expect(convertQty(180, 'g', 'db', egg)).toBe(3);
  });
  it('converts ml to grams by density', () => expect(convertQty(100, 'ml', 'g', milk)).toBeCloseTo(103));
  it('returns null when information is missing', () => expect(convertQty(1, 'db', 'g', milk)).toBeNull());
});
