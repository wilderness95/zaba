import { dailyDigest } from '../digest';

describe('dailyDigest', () => {
  it('lists meals and items expiring today and tomorrow', () => {
    const d = dailyDigest({
      date: '2026-12-14',
      pantry: [
        { name: 'Tejföl', expiry: '2026-12-14' },
        { name: 'Tej', expiry: '2026-12-15' },
        { name: 'Rizs', expiry: null },
      ],
      meals: [{ mealLabel: 'Ebéd', recipeName: 'Paprikás krumpli' }],
    });
    expect(d).toEqual({
      title: 'Ma lejár valami a hűtőben',
      body: 'Ma: Paprikás krumpli (ebéd). Ma lejár: Tejföl. Holnap lejár: Tej.',
    });
  });
  it('crosses month ends', () => {
    expect(dailyDigest({ date: '2026-12-31', pantry: [{ name: 'Tej', expiry: '2027-01-01' }], meals: [] })?.body).toBe('Holnap lejár: Tej.');
  });
  it('shortens long lists', () => {
    const pantry = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => ({ name, expiry: '2026-12-14' }));
    expect(dailyDigest({ date: '2026-12-14', pantry, meals: [] })?.body).toBe('Ma lejár: a, b, c, d és még 2.');
  });
  it('says nothing on a quiet day', () => {
    expect(dailyDigest({ date: '2026-12-14', pantry: [], meals: [] })).toBeNull();
  });
});
