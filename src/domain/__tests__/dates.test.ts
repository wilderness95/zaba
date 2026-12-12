import { addDays, diffDays, formatShortDate, isIsoDate } from '../dates';

describe('dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('computes day differences', () => {
    expect(diffDays('2026-12-12', '2026-12-15')).toBe(3);
    expect(diffDays('2026-12-12', '2026-12-10')).toBe(-2);
  });
  it('validates ISO dates', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-1-5')).toBe(false);
  });
  it('formats short dates with weekday', () => {
    expect(formatShortDate('2026-12-12', true)).toBe('12.12. szombat');
  });
});
