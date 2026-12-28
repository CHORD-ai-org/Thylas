import type { CotDiffStat } from './types';

/**
 * Format elapsed duration to match the crisp tabular style:
 *   0–59,949 ms  -> "0.7s", "21.3s"
 *   >= 59,950 ms -> "1m 12s", "2m 04s"
 */
export function formatElapsed(ms: number | undefined): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return '';
  if (ms < 59_950) {
    const secs = ms / 1000;
    return `${secs.toFixed(1)}s`;
  }
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

/** True when a diff stat has at least one non-zero counter worth displaying. */
export function hasDiffStat(diff: CotDiffStat | undefined): boolean {
  if (!diff) return false;
  return (typeof diff.added === 'number' && diff.added > 0) || (typeof diff.removed === 'number' && diff.removed > 0);
}
