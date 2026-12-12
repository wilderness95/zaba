import { formatHuf, formatQty, parseDecimal } from '../format';

describe('format', () => {
  it('parses Hungarian decimals', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal(' 330 ')).toBe(330);
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });
  it('formats quantities', () => {
    expect(formatQty(330, 'g')).toBe('330 g');
    expect(formatQty(1500, 'g')).toBe('1,5 kg');
    expect(formatQty(1000, 'ml')).toBe('1 l');
    expect(formatQty(2, 'db')).toBe('2 db');
  });
  it('formats forints', () => expect(formatHuf(12345.6)).toMatch(/^12\s?346 Ft$/));
});
