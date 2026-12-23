import { describe, expect, it } from 'vitest';
import {
  CONTEXT_MAX_CHARS,
  clampRange,
  estimateCharsFromSizeLabel,
  evaluateBudget,
  fitRangesToLimit,
  formatChars,
} from './context-budget';

describe('context-budget', () => {
  it('sums readable sources and excludes unread references', () => {
    const summary = evaluateBudget([
      { id: 'a', name: 'spec.md', kind: 'note', totalChars: 12_000 },
      { id: 'b', name: 'api.md', kind: 'file', totalChars: 15_000 },
      { id: 'c', name: 'Notion', kind: 'integration', totalChars: 50_000, unread: true },
    ]);
    expect(summary.used).toBe(27_000);
    expect(summary.overBudget).toBe(false);
    expect(summary.nearLimit).toBe(true);
    expect(summary.entries[2]).toMatchObject({ usedChars: 0, unread: true, truncated: false });
  });

  it('flags over-budget honestly with exact overBy count', () => {
    const summary = evaluateBudget([
      { id: 'a', name: 'big.md', kind: 'note', totalChars: CONTEXT_MAX_CHARS + 4500 },
    ]);
    expect(summary.overBudget).toBe(true);
    expect(summary.overBy).toBe(4500);
    expect(summary.nearLimit).toBe(false);
  });

  it('applies manual range and emits an explicit truncationReason', () => {
    const summary = evaluateBudget([
      { id: 'a', name: 'notes.md', kind: 'note', totalChars: 20_000, range: { start: 1000, end: 5000 } },
    ]);
    expect(summary.used).toBe(4000);
    expect(summary.entries[0]?.truncated).toBe(true);
    expect(summary.entries[0]?.truncationReason).toBe('chars 1000..5000 of 20000');
  });

  it('clamps invalid ranges safely', () => {
    expect(clampRange({ start: -50, end: 999 }, 500)).toEqual({ start: 0, end: 500 });
    expect(clampRange({ start: 400, end: 200 }, 500)).toEqual({ start: 400, end: 400 });
  });

  it('fits oversized sources proportionally while preserving smaller sources', () => {
    const ranges = fitRangesToLimit(
      [
        { id: 'small', name: 'small.md', kind: 'note', totalChars: 2000 },
        { id: 'large1', name: 'large1.md', kind: 'file', totalChars: 30_000 },
        { id: 'large2', name: 'large2.md', kind: 'file', totalChars: 30_000 },
      ],
      32_000,
    );
    expect(ranges.get('small')).toEqual({ start: 0, end: 2000 });
    expect(ranges.get('large1')).toEqual({ start: 0, end: 15_000 });
    expect(ranges.get('large2')).toEqual({ start: 0, end: 15_000 });

    const fitted = evaluateBudget(
      [
        { id: 'small', name: 'small.md', kind: 'note', totalChars: 2000, range: ranges.get('small') },
        { id: 'large1', name: 'large1.md', kind: 'file', totalChars: 30_000, range: ranges.get('large1') },
        { id: 'large2', name: 'large2.md', kind: 'file', totalChars: 30_000, range: ranges.get('large2') },
      ],
      32_000,
    );
    expect(fitted.overBudget).toBe(false);
    expect(fitted.used).toBe(32_000);
  });

  it('formats character counts and parses size labels', () => {
    expect(formatChars(850)).toBe('850');
    expect(formatChars(14_200)).toBe('14.2k');
    expect(formatChars(32_000)).toBe('32k');
    expect(estimateCharsFromSizeLabel('10 KB')).toBe(10_240);
    expect(estimateCharsFromSizeLabel('1.5 MB')).toBe(1_572_864);
    expect(estimateCharsFromSizeLabel(undefined)).toBe(0);
  });
});
