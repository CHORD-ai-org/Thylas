/**
 * Pure 52-week GitHub-style contribution heatmap engine.
 *
 * Aggregates genuine local timestamps from Thylas stores (Threads/messages,
 * Notes, Coworker creations/events, Recent workspace touches) into Sunday-to-
 * Saturday calendar columns with deterministic 0–4 intensity quantization and
 * streak statistics. Zero fabricated filler data.
 */

export type ActivityCategory = 'thread' | 'note' | 'coworker' | 'workspace';

export type ActivityEvent = {
  at: number;
  category: ActivityCategory;
  label?: string;
};

export type HeatmapDay = {
  /** Local YYYY-MM-DD key. */
  dateKey: string;
  /** Midnight local epoch ms. */
  dateMs: number;
  /** True when the cell is in the future (after `today` in the final week column). */
  future: boolean;
  total: number;
  level: 0 | 1 | 2 | 3 | 4;
  breakdown: Record<ActivityCategory, number>;
};

export type HeatmapMonthLabel = {
  label: string;
  weekIndex: number;
};

export type HeatmapModel = {
  /** Columns (weeks), each containing 7 days (Sun=0 .. Sat=6). */
  weeks: HeatmapDay[][];
  monthLabels: HeatmapMonthLabel[];
  totalCount: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  maxDayCount: number;
};

const DAY_MS = 86_400_000;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function toLocalDateKey(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDay(epochMs: number): number {
  const d = new Date(epochMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function formatHeatmapDate(epochMs: number): string {
  const d = new Date(epochMs);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** Parse relative human age strings from seed Recent items (e.g. "2h ago", "yesterday", "4d ago"). */
export function approximateRecentTimestamp(when: string, nowMs: number): number | null {
  const lower = when.trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'just now' || lower === 'now' || lower === 'today') return nowMs;
  if (lower === 'yesterday') return nowMs - DAY_MS;
  const minMatch = /^(\d+)m(?:\s+ago)?$/.exec(lower);
  if (minMatch) return nowMs - Number(minMatch[1]) * 60_000;
  const hrMatch = /^(\d+)h(?:\s+ago)?$/.exec(lower);
  if (hrMatch) return nowMs - Number(hrMatch[1]) * 3_600_000;
  const dayMatch = /^(\d+)d(?:\s+ago)?$/.exec(lower);
  if (dayMatch) return nowMs - Number(dayMatch[1]) * DAY_MS;
  const wkMatch = /^(\d+)w(?:\s+ago)?$/.exec(lower);
  if (wkMatch) return nowMs - Number(wkMatch[1]) * 7 * DAY_MS;
  return null;
}

export function quantizeLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (maxCount <= 1) return 4;
  const ratio = count / Math.max(maxCount, 4);
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/**
 * Build a 53-week (GitHub-style) calendar grid ending on the Saturday of `nowMs`'s week.
 */
export function buildHeatmap(events: readonly ActivityEvent[], nowMs = Date.now(), weekCount = 52): HeatmapModel {
  const todayStart = startOfLocalDay(nowMs);
  const todayDate = new Date(todayStart);
  const todayDow = todayDate.getDay(); // 0 = Sun .. 6 = Sat

  // Start on the Sunday `weekCount` weeks prior so the final column contains today.
  const startDate = new Date(todayStart);
  startDate.setDate(startDate.getDate() - todayDow - (weekCount - 1) * 7);
  const gridStartMs = startDate.getTime();

  const buckets = new Map<string, { total: number; breakdown: Record<ActivityCategory, number> }>();
  for (const ev of events) {
    if (!Number.isFinite(ev.at)) continue;
    const dayStart = startOfLocalDay(ev.at);
    if (dayStart < gridStartMs || dayStart > todayStart) continue;
    const key = toLocalDateKey(dayStart);
    const existing = buckets.get(key) ?? {
      total: 0,
      breakdown: { thread: 0, note: 0, coworker: 0, workspace: 0 },
    };
    existing.total += 1;
    existing.breakdown[ev.category] += 1;
    buckets.set(key, existing);
  }

  let maxDayCount = 0;
  for (const b of buckets.values()) {
    if (b.total > maxDayCount) maxDayCount = b.total;
  }

  const weeks: HeatmapDay[][] = [];
  const monthLabels: HeatmapMonthLabel[] = [];
  let lastLabeledMonth = -1;
  let totalCount = 0;
  let activeDays = 0;
  let longestStreak = 0;
  let runningStreak = 0;

  const cursor = new Date(gridStartMs);
  for (let w = 0; w < weekCount; w += 1) {
    const col: HeatmapDay[] = [];
    for (let d = 0; d < 7; d += 1) {
      const dateMs = cursor.getTime();
      const dateKey = toLocalDateKey(dateMs);
      const future = dateMs > todayStart;
      const bucket = future ? undefined : buckets.get(dateKey);
      const total = bucket?.total ?? 0;
      const breakdown = bucket?.breakdown ?? { thread: 0, note: 0, coworker: 0, workspace: 0 };

      if (d === 0) {
        const month = cursor.getMonth();
        // Skip a stub leading week (e.g. Dec 28) if the next week starts a new month,
        // so "Jan" is never crowded out at the left edge.
        const nextWeekMonth = new Date(dateMs + 7 * DAY_MS).getMonth();
        const isLeadingStub = w === 0 && nextWeekMonth !== month;
        if (!isLeadingStub && month !== lastLabeledMonth) {
          if (monthLabels.length === 0 || w - monthLabels[monthLabels.length - 1]!.weekIndex >= 3) {
            monthLabels.push({ label: MONTH_NAMES[month]!, weekIndex: w });
          }
          lastLabeledMonth = month;
        }
      }

      if (!future) {
        totalCount += total;
        if (total > 0) {
          activeDays += 1;
          runningStreak += 1;
          if (runningStreak > longestStreak) longestStreak = runningStreak;
        } else {
          runningStreak = 0;
        }
      }

      col.push({
        dateKey,
        dateMs,
        future,
        total,
        level: future ? 0 : quantizeLevel(total, maxDayCount),
        breakdown,
      });

      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(col);
  }

  // Current streak: count backwards from today (or yesterday if today has 0 so far).
  const flatPast = weeks.flat().filter((day) => !day.future);
  let currentStreak = 0;
  let idx = flatPast.length - 1;
  if (idx >= 0 && flatPast[idx]!.total === 0) {
    idx -= 1;
  }
  while (idx >= 0 && flatPast[idx]!.total > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  return {
    weeks,
    monthLabels,
    totalCount,
    activeDays,
    currentStreak,
    longestStreak,
    maxDayCount,
  };
}
