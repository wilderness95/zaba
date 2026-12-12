import { findStepTimers, formatCountdown } from '../stepTimers';

describe('findStepTimers', () => {
  it('finds a single time', () => {
    expect(findStepTimers('A zabpelyhet a tejjel felforraljuk, és 5 percig főzzük.')).toEqual([
      { minMinutes: 5, maxMinutes: 5, text: '5 perc' },
    ]);
  });
  it('finds a range with an en dash', () => {
    expect(findStepTimers('180 °C-on 35–40 percig sütjük.')[0]).toMatchObject({ minMinutes: 35, maxMinutes: 40 });
  });
  it('does not read temperatures as times', () => {
    expect(findStepTimers('200 fokon 25 percig sütjük')).toHaveLength(1);
  });
  it('finds hours', () => {
    expect(findStepTimers('Legalább 1,5 órát pihentetjük.')[0]).toMatchObject({ minMinutes: 90 });
  });
  it('ignores vague times', () => {
    expect(findStepTimers('még pár percig forraljuk')).toEqual([]);
  });
});

it('formats a countdown', () => {
  expect(formatCountdown(65)).toBe('01:05');
  expect(formatCountdown(3725)).toBe('1:02:05');
});
