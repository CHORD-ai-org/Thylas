import { describe, expect, it } from 'vitest';
import {
  approximateRecentTimestamp,
  buildHeatmap,
  quantizeLevel,
  toLocalDateKey,
  type ActivityEvent,
} from './activity-heatmap';

const DAY_MS = 86_400_000;

describe('activity-heatmap', () => {
  it('builds 52 Sunday-to-Saturday columns ending on the current week', () => {
    const now = new Date(2026, 11, 25, 15, 0, 0).getTime(); // Fri Dec 25, 2026
    const model = buildHeatmap([], now, 52);

    expect(model.weeks).toHaveLength(52);
    expect(model.weeks.every((w) => w.length === 7)).toBe(true);
    expect(model.totalCount).toBe(0);
    expect(model.currentStreak).toBe(0);
    // Saturday Dec 26 should be marked future
    expect(model.weeks[51]![6]!.future).toBe(true);
    expect(model.weeks[51]![5]!.future).toBe(false);
    expect(model.weeks[51]![5]!.dateKey).toBe('2026-12-25');
  });

  it('aggregates categories, computes streaks, and quantizes levels', () => {
    const now = new Date(2026, 11, 25, 15, 0, 0).getTime();
    const events: ActivityEvent[] = [
      { at: now, category: 'thread' },
      { at: now - 1000, category: 'note' },
      { at: now - 2000, category: 'note' },
      { at: now - 3000, category: 'coworker' },
      { at: now - DAY_MS, category: 'workspace' },
      { at: now - 2 * DAY_MS, category: 'thread' },
      { at: now - 10 * DAY_MS, category: 'coworker' },
    ];

    const model = buildHeatmap(events, now, 52);
    expect(model.totalCount).toBe(7);
    expect(model.activeDays).toBe(4);
    expect(model.currentStreak).toBe(3);
    expect(model.longestStreak).toBe(3);

    const today = model.weeks.flat().find((d) => d.dateKey === toLocalDateKey(now));
    expect(today?.total).toBe(4);
    expect(today?.level).toBe(4);
    expect(today?.breakdown).toEqual({ thread: 1, note: 2, coworker: 1, workspace: 0 });
  });

  it('parses relative timestamps and quantizes boundaries cleanly', () => {
    const now = new Date(2026, 11, 25, 12, 0, 0).getTime();
    expect(approximateRecentTimestamp('yesterday', now)).toBe(now - DAY_MS);
    expect(approximateRecentTimestamp('4d ago', now)).toBe(now - 4 * DAY_MS);
    expect(approximateRecentTimestamp('unknown', now)).toBeNull();
    expect(quantizeLevel(0, 10)).toBe(0);
    expect(quantizeLevel(1, 1)).toBe(4);
    expect(quantizeLevel(2, 8)).toBe(1);
    expect(quantizeLevel(8, 8)).toBe(4);
  });
});
