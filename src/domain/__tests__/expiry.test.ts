import { effectiveExpiry, expiryLabel, expiryStatus } from '../expiry';

describe('effectiveExpiry', () => {
  it('uses the printed date when unopened', () => {
    expect(effectiveExpiry({ expiresAt: '2026-12-20', openedAt: null }, 4)).toBe('2026-12-20');
  });
  it('shortens after opening', () => {
    expect(effectiveExpiry({ expiresAt: '2026-12-20', openedAt: '2026-12-12' }, 4)).toBe('2026-12-16');
  });
  it('keeps the printed date if it is earlier than the opened shelf life', () => {
    expect(effectiveExpiry({ expiresAt: '2026-12-13', openedAt: '2026-12-12' }, 4)).toBe('2026-12-13');
  });
  it('returns null without any date', () => {
    expect(effectiveExpiry({ expiresAt: null, openedAt: null }, 4)).toBeNull();
  });
});

describe('expiryStatus', () => {
  const today = '2026-12-12';
  it.each([
    ['2026-12-11', 'expired', 'lejárt'],
    ['2026-12-12', 'today', 'ma lejár'],
    ['2026-12-13', 'soon', 'holnap lejár'],
    ['2026-12-14', 'soon', '2 nap'],
    ['2026-12-20', 'ok', '8 nap'],
  ])('%s -> %s', (date, status, label) => {
    const r = expiryStatus(date, today);
    expect(r.status).toBe(status);
    expect(expiryLabel(r.status, r.daysLeft)).toBe(label);
  });
});
