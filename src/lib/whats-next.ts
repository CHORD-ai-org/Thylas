/**
 * Pure synthesis, ranking, and scheduling helpers for Overview's "What's Next?"
 * ambient gradient strip. Zero app/UI imports so it stays 100% unit-testable.
 */

export const WHATS_NEXT_CADENCES = ['1h', '4h', 'daily', 'manual'] as const;
export type WhatsNextCadence = (typeof WHATS_NEXT_CADENCES)[number];

export const CADENCE_LABEL: Record<WhatsNextCadence, string> = {
  '1h': 'Every 1h',
  '4h': 'Every 4h',
  daily: 'Daily',
  manual: 'Manual',
};

export const CADENCE_MS: Record<Exclude<WhatsNextCadence, 'manual'>, number> = {
  '1h': 60 * 60 * 1000,
  '4h': 4 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
};

export function isWhatsNextCadence(value: unknown): value is WhatsNextCadence {
  return (
    typeof value === 'string' &&
    (WHATS_NEXT_CADENCES as readonly string[]).includes(value)
  );
}

export function isScheduleDue(
  lastGeneratedAt: number,
  cadence: WhatsNextCadence,
  now = Date.now(),
): boolean {
  if (cadence === 'manual') return false;
  if (!Number.isFinite(lastGeneratedAt) || lastGeneratedAt <= 0) return true;
  return now - lastGeneratedAt >= CADENCE_MS[cadence];
}

export function formatUpdatedAgo(epochMs: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.round((now - epochMs) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

export type WhatsNextKind = 'decision' | 'inbox' | 'run' | 'resume';

export type WhatsNextItem = {
  id: string;
  title: string;
  detail: string;
  source: string;
  kind: WhatsNextKind;
  route: string;
  actionLabel: string;
  priority: number;
};

export type WhatsNextSignals = {
  needsInputRuns: ReadonlyArray<{
    id: string;
    name: string;
    workspace: string;
    question: string;
    when: string;
    route: string;
  }>;
  failedRuns: ReadonlyArray<{
    id: string;
    name: string;
    workspace: string;
    when: string;
    route: string;
  }>;
  liveRun: {
    id: string;
    name: string;
    workspace: string;
    activity: string;
    artifactCount: number;
    route: string;
  } | null;
  unreadInbox: ReadonlyArray<{
    id: string;
    title: string;
    preview: string;
    sender: string;
    needsAttention: boolean;
    route: string;
  }>;
  recentObjects: ReadonlyArray<{
    id: string;
    label: string;
    kind: string;
    workspace: string;
    when: string;
    route: string;
  }>;
};

/**
 * Synthesizes a calm, ranked queue of actionable next steps from live signals.
 * Always aims to surface 5–7 high-signal entries so the gradient viewport
 * comfortably reveals 2–3 rows while inviting smooth downward scrolling.
 */
export function synthesizeWhatsNext(
  signals: WhatsNextSignals,
  dismissedIds: ReadonlySet<string> = new Set(),
): WhatsNextItem[] {
  const items: WhatsNextItem[] = [];
  const seenRoutes = new Set<string>();

  const push = (item: WhatsNextItem) => {
    if (dismissedIds.has(item.id) || seenRoutes.has(item.route)) return;
    seenRoutes.add(item.route);
    items.push(item);
  };

  for (const run of signals.needsInputRuns) {
    push({
      id: `next-run-${run.id}`,
      title: `Answer ${run.name} — ${run.question}`,
      detail: `${run.workspace} · Waiting ${run.when}`,
      source: 'Decision',
      kind: 'decision',
      route: run.route,
      actionLabel: 'Respond',
      priority: 100,
    });
  }

  for (const inbox of signals.unreadInbox.filter((i) => i.needsAttention).slice(0, 2)) {
    push({
      id: `next-inbox-${inbox.id}`,
      title: inbox.title,
      detail: `${inbox.sender} · ${inbox.preview}`,
      source: 'Inbox',
      kind: 'inbox',
      route: inbox.route,
      actionLabel: 'Review',
      priority: 90,
    });
  }

  for (const run of signals.failedRuns.slice(0, 1)) {
    push({
      id: `next-fail-${run.id}`,
      title: `Inspect failed run ${run.name}`,
      detail: `${run.workspace} · Stopped ${run.when}`,
      source: 'Process',
      kind: 'decision',
      route: run.route,
      actionLabel: 'Inspect',
      priority: 82,
    });
  }

  if (signals.liveRun) {
    const lr = signals.liveRun;
    push({
      id: `next-live-${lr.id}`,
      title: `Check emerging output from ${lr.name}`,
      detail: `${lr.workspace} · Running ${lr.activity} · ${lr.artifactCount} artifacts`,
      source: 'Live run',
      kind: 'run',
      route: lr.route,
      actionLabel: 'Open run',
      priority: 75,
    });
  }

  for (const inbox of signals.unreadInbox.filter((i) => !i.needsAttention).slice(0, 2)) {
    push({
      id: `next-inbox-${inbox.id}`,
      title: inbox.title,
      detail: `${inbox.sender} · ${inbox.preview}`,
      source: 'Inbox',
      kind: 'inbox',
      route: inbox.route,
      actionLabel: 'Read',
      priority: 64,
    });
  }

  for (const obj of signals.recentObjects.slice(0, 3)) {
    push({
      id: `next-rec-${obj.id}`,
      title: `Pick up ${obj.label}`,
      detail: `${obj.workspace} · ${obj.kind} · ${obj.when}`,
      source: 'Continue',
      kind: 'resume',
      route: obj.route,
      actionLabel: 'Open',
      priority: 50,
    });
  }

  return items.sort((a, b) => b.priority - a.priority).slice(0, 7);
}
