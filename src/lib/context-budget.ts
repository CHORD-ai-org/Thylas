/**
 * Pure context budget estimator & slicing helpers (M1-2).
 *
 * Keeps `CONTEXT_MAX_CHARS` explicitly decoupled from `AI_MAX_PROMPT` (8000):
 * the prompt cap governs what the user types this turn; the context budget
 * governs the bound materials resolved into the upstream payload.
 *
 * Pure module: no DOM, no store, no network.
 */

export const CONTEXT_MAX_CHARS = 32_000;
export const CONTEXT_WARN_RATIO = 0.8;

export type BudgetRange = {
  /** Inclusive 0-based start character offset. */
  start: number;
  /** Exclusive end character offset. */
  end: number;
};

export type BudgetSourceInput = {
  id: string;
  name: string;
  kind: string;
  /** Total available characters for this source (0 if unread/metadata-only). */
  totalChars: number;
  /** Explicit user-selected range, if any. */
  range?: BudgetRange;
  /** True when the source is declared as reference only (e.g. integration). */
  unread?: boolean;
};

export type BudgetEntry = {
  id: string;
  name: string;
  kind: string;
  totalChars: number;
  usedChars: number;
  truncated: boolean;
  truncationReason?: string;
  unread: boolean;
};

export type BudgetSummary = {
  limit: number;
  used: number;
  overBy: number;
  overBudget: boolean;
  nearLimit: boolean;
  ratio: number;
  entries: BudgetEntry[];
};

export function clampRange(range: BudgetRange, totalChars: number): BudgetRange {
  const safeTotal = Math.max(0, Math.floor(totalChars));
  const start = Math.max(0, Math.min(safeTotal, Math.floor(range.start)));
  const end = Math.max(start, Math.min(safeTotal, Math.floor(range.end)));
  return { start, end };
}

export function evaluateBudget(
  sources: readonly BudgetSourceInput[],
  limit = CONTEXT_MAX_CHARS,
): BudgetSummary {
  const safeLimit = Math.max(1, Math.floor(limit));
  let used = 0;

  const entries: BudgetEntry[] = sources.map((src) => {
    const totalChars = Math.max(0, Math.floor(src.totalChars));
    if (src.unread) {
      return {
        id: src.id,
        name: src.name,
        kind: src.kind,
        totalChars,
        usedChars: 0,
        truncated: false,
        unread: true,
      };
    }

    if (src.range) {
      const clamped = clampRange(src.range, totalChars);
      const usedChars = clamped.end - clamped.start;
      const truncated = usedChars < totalChars;
      used += usedChars;
      return {
        id: src.id,
        name: src.name,
        kind: src.kind,
        totalChars,
        usedChars,
        truncated,
        ...(truncated
          ? { truncationReason: `chars ${clamped.start}..${clamped.end} of ${totalChars}` }
          : {}),
        unread: false,
      };
    }

    used += totalChars;
    return {
      id: src.id,
      name: src.name,
      kind: src.kind,
      totalChars,
      usedChars: totalChars,
      truncated: false,
      unread: false,
    };
  });

  const overBy = Math.max(0, used - safeLimit);
  const ratio = used / safeLimit;
  return {
    limit: safeLimit,
    used,
    overBy,
    overBudget: overBy > 0,
    nearLimit: !overBy && ratio >= CONTEXT_WARN_RATIO,
    ratio,
    entries,
  };
}

/**
 * Computes proportional per-source truncation ranges so the total fits inside
 * `limit` without dropping any source entirely. Sources that already fit stay
 * untouched when smaller than an equal share; only oversized entries shrink.
 */
export function fitRangesToLimit(
  sources: readonly BudgetSourceInput[],
  limit = CONTEXT_MAX_CHARS,
): Map<string, BudgetRange> {
  const result = new Map<string, BudgetRange>();
  const readable = sources.filter((s) => !s.unread && s.totalChars > 0);
  if (readable.length === 0) return result;

  const totalCurrent = readable.reduce((sum, s) => {
    const len = s.range ? clampRange(s.range, s.totalChars).end - clampRange(s.range, s.totalChars).start : s.totalChars;
    return sum + len;
  }, 0);
  if (totalCurrent <= limit) return result;

  let remainingLimit = Math.max(0, Math.floor(limit));
  const sorted = [...readable].sort((a, b) => a.totalChars - b.totalChars);
  let remainingCount = sorted.length;

  for (const src of sorted) {
    const current = src.range ? clampRange(src.range, src.totalChars) : { start: 0, end: src.totalChars };
    const currentLen = current.end - current.start;
    const fairShare = Math.floor(remainingLimit / remainingCount);
    const alloc = Math.min(currentLen, Math.max(0, fairShare));
    result.set(src.id, { start: current.start, end: current.start + alloc });
    remainingLimit -= alloc;
    remainingCount -= 1;
  }

  return result;
}

export function formatChars(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v < 1000) return `${v}`;
  const k = v / 1000;
  return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}k`;
}

/** Estimate a readable character count from a human file-size string like "4.2 KB" or "120 B". */
export function estimateCharsFromSizeLabel(sizeLabel: string | undefined): number {
  if (!sizeLabel) return 0;
  const match = /^([\d.]+)\s*(B|KB|MB|GB)$/i.exec(sizeLabel.trim());
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 0) return 0;
  const unit = (match[2] ?? 'B').toUpperCase();
  if (unit === 'B') return Math.round(num);
  if (unit === 'KB') return Math.round(num * 1024);
  if (unit === 'MB') return Math.round(num * 1024 * 1024);
  return Math.round(num * 1024 * 1024 * 1024);
}
