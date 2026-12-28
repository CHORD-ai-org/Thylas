import { describe, expect, it } from 'vitest';
import { formatElapsed, hasDiffStat } from './format';

describe('formatElapsed', () => {
  it('returns empty string for undefined, negative, or non-finite values', () => {
    expect(formatElapsed(undefined)).toBe('');
    expect(formatElapsed(-100)).toBe('');
    expect(formatElapsed(Number.NaN)).toBe('');
  });

  it('formats sub-minute durations with one decimal place', () => {
    expect(formatElapsed(0)).toBe('0.0s');
    expect(formatElapsed(120)).toBe('0.1s');
    expect(formatElapsed(700)).toBe('0.7s');
    expect(formatElapsed(21_340)).toBe('21.3s');
    expect(formatElapsed(46_900)).toBe('46.9s');
  });

  it('rolls over cleanly to minutes and zero-padded seconds', () => {
    expect(formatElapsed(59_950)).toBe('1m 00s');
    expect(formatElapsed(72_400)).toBe('1m 12s');
    expect(formatElapsed(124_000)).toBe('2m 04s');
  });
});

describe('hasDiffStat', () => {
  it('reports false when empty or zero', () => {
    expect(hasDiffStat(undefined)).toBe(false);
    expect(hasDiffStat({})).toBe(false);
    expect(hasDiffStat({ added: 0, removed: 0 })).toBe(false);
  });

  it('reports true when added or removed is positive', () => {
    expect(hasDiffStat({ added: 7 })).toBe(true);
    expect(hasDiffStat({ removed: 3 })).toBe(true);
    expect(hasDiffStat({ added: 12, removed: 3 })).toBe(true);
  });
});
