import { describe, expect, it } from 'vitest';
import {
  buildMonthWeeks,
  lunarDayLabel,
  lunarMonthRangeLabel,
  packWeekEvents,
  type CalendarEvent,
} from './calendar';

const EVENTS: CalendarEvent[] = [
  {
    id: 'e-long',
    title: 'Multi-day sprint',
    startDate: '2026-12-01',
    endDate: '2026-12-04',
    color: 'sky',
  },
  {
    id: 'e-cross',
    title: 'Cross week',
    startDate: '2026-12-04',
    endDate: '2026-12-08',
    color: 'sage',
  },
  {
    id: 'e-day1',
    title: 'Single A',
    startDate: '2026-12-02',
    endDate: '2026-12-02',
    color: 'tomato',
  },
  {
    id: 'e-day2',
    title: 'Single B',
    startDate: '2026-12-02',
    endDate: '2026-12-02',
    color: 'banana',
  },
];

describe('calendar', () => {
  it('builds Sunday-first month grids with solar terms', () => {
    const weeks = buildMonthWeeks(2026, 11, '2026-12-30'); // Dec 2026
    expect(weeks.length).toBeGreaterThanOrEqual(5);
    expect(weeks[0]?.length).toBe(7);
    expect(weeks.flat().some((d) => d.dateKey === '2026-12-30' && d.isToday)).toBe(true);
    expect(lunarDayLabel('2026-12-21')).toBe('冬至');
    expect(lunarMonthRangeLabel(2026, 11)).toContain('农历');
  });

  it('packs multi-day spanning bars into non-overlapping lanes and tracks overflow', () => {
    const weeks = buildMonthWeeks(2026, 11, '2026-12-30');
    const firstWeek = weeks[0]!; // Sun Nov 29 .. Sat Dec 5
    const packed = packWeekEvents(firstWeek, EVENTS, 2);

    const longBar = packed.visibleBars.find((b) => b.event.id === 'e-long');
    const crossBar = packed.visibleBars.find((b) => b.event.id === 'e-cross');
    expect(longBar?.startCol).toBe(2); // Tue Dec 1
    expect(longBar?.span).toBe(4);
    expect(crossBar?.continuesRight).toBe(true);
    expect(crossBar?.lane).toBe(0); // e-cross (5 days) > e-long (4 days) → lane 0
    expect(longBar?.lane).toBe(1); // overlaps Dec 4 → lane 1
    expect(packed.overflowByCol[3]).toBeGreaterThanOrEqual(1); // Dec 2 overflow
  });
});
