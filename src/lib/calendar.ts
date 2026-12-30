/**
 * Pure Calendar domain logic (zero DOM / React / storage deps):
 * - Local ISO date keys (`YYYY-MM-DD`) and safe calendar arithmetic
 * - Built-in Chinese Lunar calendar labels via `Intl.DateTimeFormat('zh-CN-u-ca-chinese')`
 * - Solar term hints (立冬, 小雪, 冬至, 小寒, …) for common months
 * - Month grid builder (6 or 5 rows × 7 columns, Sunday-first to match reference)
 * - Multi-day horizontal lane packing algorithm for crisp Google Calendar–style bars
 */

export type CalendarColor =
  | 'sky'
  | 'sage'
  | 'tomato'
  | 'tangerine'
  | 'banana'
  | 'grape'
  | 'cocoa'
  | 'graphite';

export type CalendarView = 'month' | 'week' | 'agenda';
export type CalendarMode = 'calendar' | 'tasks';

export type CalendarEvent = {
  id: string;
  title: string;
  /** Local ISO date `YYYY-MM-DD` (inclusive). */
  startDate: string;
  /** Local ISO date `YYYY-MM-DD` (inclusive). Equals `startDate` for single-day events. */
  endDate: string;
  /** Optional local time label like `04:30` or `14:00`. */
  startTime?: string;
  color: CalendarColor;
  /** Optional short note / location. */
  note?: string;
  /** True when the entry also appears in the Tasks checklist view. */
  isTask?: boolean;
  done?: boolean;
  /** Category label for quick filtering. */
  category?: string;
};

export type CalendarSwatch = {
  id: CalendarColor;
  label: string;
  bg: string;
  fg: string;
  soft: string;
};

export const CALENDAR_SWATCHES: readonly CalendarSwatch[] = [
  { id: 'sky', label: 'Blue', bg: '#039be5', fg: '#ffffff', soft: 'rgba(3, 155, 229, 0.16)' },
  { id: 'sage', label: 'Green', bg: '#0b8043', fg: '#ffffff', soft: 'rgba(11, 128, 67, 0.18)' },
  { id: 'tomato', label: 'Red', bg: '#d50000', fg: '#ffffff', soft: 'rgba(213, 0, 0, 0.18)' },
  { id: 'tangerine', label: 'Orange', bg: '#f47c18', fg: '#ffffff', soft: 'rgba(244, 124, 24, 0.18)' },
  { id: 'banana', label: 'Yellow', bg: '#e6b422', fg: '#151618', soft: 'rgba(230, 180, 34, 0.18)' },
  { id: 'grape', label: 'Purple', bg: '#9b59b6', fg: '#ffffff', soft: 'rgba(155, 89, 182, 0.18)' },
  { id: 'cocoa', label: 'Brown', bg: '#795548', fg: '#ffffff', soft: 'rgba(121, 85, 72, 0.22)' },
  { id: 'graphite', label: 'Slate', bg: '#616161', fg: '#ffffff', soft: 'rgba(97, 97, 97, 0.22)' },
];

export const SWATCH_BY_ID: Record<CalendarColor, CalendarSwatch> = Object.fromEntries(
  CALENDAR_SWATCHES.map((s) => [s.id, s]),
) as Record<CalendarColor, CalendarSwatch>;

export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map((n) => Number(n));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function addDays(key: string, delta: number): string {
  const dt = parseDateKey(key);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

export function diffDays(aKey: string, bKey: string): number {
  const a = parseDateKey(aKey);
  const b = parseDateKey(bKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

export function compareDateKey(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function formatTimeZh(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw ?? 0);
  const m = mRaw ?? '00';
  if (h < 12) return `上午${h}:${m}`;
  if (h === 12) return `中午12:${m}`;
  return `下午${h - 12}:${m}`;
}

/* ---- Built-in Chinese Lunar Calendar (zero external deps) ---- */

const LUNAR_DAYS = [
  '',
  '初一',
  '初二',
  '初三',
  '初四',
  '初五',
  '初六',
  '初七',
  '初八',
  '初九',
  '初十',
  '十一',
  '十二',
  '十三',
  '十四',
  '十五',
  '十六',
  '十七',
  '十八',
  '十九',
  '二十',
  '廿一',
  '廿二',
  '廿三',
  '廿四',
  '廿五',
  '廿六',
  '廿七',
  '廿八',
  '廿九',
  '三十',
] as const;

const LUNAR_MONTHS = [
  '',
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '冬月',
  '腊月',
] as const;

const SOLAR_TERMS_2026_2027: Record<string, string> = {
  '2026-10-08': '寒露',
  '2026-10-23': '霜降',
  '2026-11-07': '立冬',
  '2026-11-22': '小雪',
  '2026-12-07': '大雪',
  '2026-12-21': '冬至',
  '2027-01-05': '小寒',
  '2027-01-20': '大寒',
  '2027-02-04': '立春',
  '2027-02-19': '雨水',
  '2027-03-06': '惊蛰',
  '2027-03-21': '春分',
};

let lunarFormatter: Intl.DateTimeFormat | null | undefined;

function getLunarParts(dateKey: string): { month: number; day: number } | null {
  try {
    if (lunarFormatter === undefined) {
      lunarFormatter = new Intl.DateTimeFormat('en-US-u-ca-chinese', {
        month: 'numeric',
        day: 'numeric',
      });
    }
    if (!lunarFormatter) return null;
    const parts = lunarFormatter.formatToParts(parseDateKey(dateKey));
    const mStr = parts.find((p) => p.type === 'month')?.value ?? '';
    const dStr = parts.find((p) => p.type === 'day')?.value ?? '';
    const month = Number.parseInt(mStr, 10);
    const day = Number.parseInt(dStr, 10);
    if (!Number.isFinite(month) || !Number.isFinite(day)) return null;
    return { month, day };
  } catch {
    return null;
  }
}

export function lunarDayLabel(dateKey: string): string {
  const term = SOLAR_TERMS_2026_2027[dateKey];
  if (term) return term;
  const parts = getLunarParts(dateKey);
  if (!parts) return '';
  if (parts.day === 1) return LUNAR_MONTHS[parts.month] ?? '初一';
  return LUNAR_DAYS[parts.day] ?? '';
}

export function lunarMonthRangeLabel(year: number, monthIndex: number): string {
  const first = toDateKey(new Date(year, monthIndex, 1));
  const last = toDateKey(new Date(year, monthIndex + 1, 0));
  const a = getLunarParts(first);
  const b = getLunarParts(last);
  if (!a || !b) return '';
  const mA = LUNAR_MONTHS[a.month] ?? '';
  const mB = LUNAR_MONTHS[b.month] ?? '';
  if (!mA) return '';
  return mA === mB ? `农历${mA}` : `农历${mA} ~ ${mB.replace(/^农历/, '')}`;
}

/* ---- Grid & Week Row Builders ---- */

export type DayCell = {
  dateKey: string;
  day: number;
  monthIndex: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  lunar: string;
};

export function buildMonthWeeks(year: number, monthIndex: number, todayKey: string): DayCell[][] {
  const firstDay = new Date(year, monthIndex, 1);
  const startDow = firstDay.getDay(); // 0 = Sun
  const lastDay = new Date(year, monthIndex + 1, 0);
  const totalDays = startDow + lastDay.getDate();
  const weekCount = totalDays > 35 ? 6 : 5;

  const gridStart = new Date(year, monthIndex, 1 - startDow);
  const weeks: DayCell[][] = [];

  for (let w = 0; w < weekCount; w += 1) {
    const row: DayCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + w * 7 + d);
      const key = toDateKey(dt);
      row.push({
        dateKey: key,
        day: dt.getDate(),
        monthIndex: dt.getMonth(),
        inCurrentMonth: dt.getMonth() === monthIndex,
        isToday: key === todayKey,
        lunar: lunarDayLabel(key),
      });
    }
    weeks.push(row);
  }
  return weeks;
}

export function buildSingleWeek(anchorKey: string, todayKey: string): DayCell[] {
  const anchor = parseDateKey(anchorKey);
  const dow = anchor.getDay();
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - dow);
  const row: DayCell[] = [];
  for (let d = 0; d < 7; d += 1) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
    const key = toDateKey(dt);
    row.push({
      dateKey: key,
      day: dt.getDate(),
      monthIndex: dt.getMonth(),
      inCurrentMonth: true,
      isToday: key === todayKey,
      lunar: lunarDayLabel(key),
    });
  }
  return row;
}

/* ---- Multi-day Event Bar Lane Packer ---- */

export type WeekBar = {
  event: CalendarEvent;
  /** 0-indexed column within week (0..6). */
  startCol: number;
  /** Number of columns spanned (1..7). */
  span: number;
  /** Vertical lane index (0, 1, 2...). */
  lane: number;
  /** True if the event starts strictly before this week. */
  continuesLeft: boolean;
  /** True if the event ends strictly after this week. */
  continuesRight: boolean;
};

export type PackedWeek = {
  visibleBars: WeekBar[];
  /** Hidden event count per column (0..6) when exceeding `maxLanes`. */
  overflowByCol: number[];
  maxLaneUsed: number;
};

export function packWeekEvents(
  weekDays: DayCell[],
  events: CalendarEvent[],
  maxLanes: number,
): PackedWeek {
  const weekStart = weekDays[0]?.dateKey;
  const weekEnd = weekDays[6]?.dateKey;
  if (!weekStart || !weekEnd) {
    return { visibleBars: [], overflowByCol: [0, 0, 0, 0, 0, 0, 0], maxLaneUsed: 0 };
  }

  /* Filter events overlapping this week */
  const overlapping = events
    .filter((ev) => ev.endDate >= weekStart && ev.startDate <= weekEnd)
    .sort((a, b) => {
      const aSpan = diffDays(a.startDate, a.endDate);
      const bSpan = diffDays(b.startDate, b.endDate);
      /* Multi-day longer spans claim upper lanes first (Google Calendar rule) */
      if (aSpan !== bSpan) return bSpan - aSpan;
      if (a.startDate !== b.startDate) return compareDateKey(a.startDate, b.startDate);
      const at = a.startTime ?? '';
      const bt = b.startTime ?? '';
      if (at !== bt) return at.localeCompare(bt);
      return a.title.localeCompare(b.title);
    });

  const lanes: Array<Array<[number, number]>> = [];
  const allBars: WeekBar[] = [];

  for (const ev of overlapping) {
    const clampedStart = ev.startDate < weekStart ? weekStart : ev.startDate;
    const clampedEnd = ev.endDate > weekEnd ? weekEnd : ev.endDate;
    const startCol = Math.max(0, Math.min(6, diffDays(weekStart, clampedStart)));
    const endCol = Math.max(startCol, Math.min(6, diffDays(weekStart, clampedEnd)));

    let laneIdx = 0;
    while (laneIdx < lanes.length) {
      const occupied = lanes[laneIdx]!;
      const collides = occupied.some(([s, e]) => !(endCol < s || startCol > e));
      if (!collides) break;
      laneIdx += 1;
    }
    if (!lanes[laneIdx]) lanes[laneIdx] = [];
    lanes[laneIdx]!.push([startCol, endCol]);

    allBars.push({
      event: ev,
      startCol,
      span: endCol - startCol + 1,
      lane: laneIdx,
      continuesLeft: ev.startDate < weekStart,
      continuesRight: ev.endDate > weekEnd,
    });
  }

  const overflowByCol = [0, 0, 0, 0, 0, 0, 0];
  const visibleBars: WeekBar[] = [];

  for (const bar of allBars) {
    if (bar.lane < maxLanes) {
      visibleBars.push(bar);
    } else {
      for (let c = bar.startCol; c < bar.startCol + bar.span; c += 1) {
        overflowByCol[c] = (overflowByCol[c] ?? 0) + 1;
      }
    }
  }

  return {
    visibleBars,
    overflowByCol,
    maxLaneUsed: Math.min(maxLanes, lanes.length),
  };
}
