/**
 * Pure Inbox domain helpers and presentation types.
 * Zero imports from the application layer (eslint lib/ purity rule).
 */

export type InboxChannel = 'official' | 'coworker' | 'coworkers' | 'human' | 'external';

export type InboxStatus = 'unread' | 'read' | 'snoozed' | 'archived';

export type InboxPriority = 'normal' | 'attention';

export type InboxDecision =
  | 'approved'
  | 'rejected'
  | 'resolved'
  | 'witness_requested'
  | 'reread_queued'
  | 'accepted';

export type InboxDensity = 'comfortable' | 'compact';

export type InboxViewPrefs = {
  density: InboxDensity;
  groupByChannel: boolean;
  showArchived: boolean;
  unreadOnly: boolean;
  attentionOnly: boolean;
};

export type InboxDiffLine = {
  type: 'ctx' | 'add' | 'del';
  text: string;
};

export type InboxTraceRow = {
  id: string;
  action:
    | 'thinking'
    | 'reflection'
    | 'task.create'
    | 'task.start'
    | 'task.complete'
    | 'task.block'
    | 'gsc.query'
    | 'gsc.append'
    | 'gsc.propose'
    | 'gsc.snapshot'
    | 'component.read'
    | 'component.write'
    | 'component.exec'
    | 'component.health'
    | 'coworker.delegate'
    | 'coworker.ask'
    | 'coworker.challenge'
    | 'coworker.handoff'
    | 'coworker.publish'
    | 'topology.switch'
    | 'gate.policy'
    | 'gate.approval';
  category: 'reasoning' | 'task' | 'gsc' | 'component' | 'coworker' | 'gate';
  status: 'done' | 'active' | 'running' | 'blocked' | 'error';
  label: string;
  target?: string;
  mono?: string;
  tag?: { label: string; tone?: 'muted' | 'ok' | 'warn' | 'error' };
  durationMs?: number;
  detailText?: string;
};

export type InboxSourceLink = {
  label: string;
  path: string;
  kind: 'thread' | 'coworker' | 'artifact' | 'note' | 'connector' | 'process' | 'board' | 'preview';
};

export type InboxPayload =
  | {
      kind: 'official';
      subtitle: string;
      heroTitle: string;
      heroDuration: string;
      chapters: Array<{ id: string; time: string; title: string; summary: string }>;
      body: string;
      resources: Array<{ label: string; meta: string; path: string }>;
    }
  | {
      kind: 'coworker';
      scope: string;
      summary: string;
      approvalTier?: 'L2' | 'L3';
      diffTarget?: string;
      diffLines?: InboxDiffLine[];
      driftNotice?: { source: string; fromRev: string; toRev: string };
      canApprove?: boolean;
      canReread?: boolean;
      canReply?: boolean;
    }
  | {
      kind: 'coworkers';
      topology: string;
      primitive: 'Challenge' | 'Handoff' | 'Digest';
      summary: string;
      disputeNote?: string;
      handoffSummary?: Array<{ key: string; value: string }>;
      trace: InboxTraceRow[];
      canRule?: boolean;
    }
  | {
      kind: 'human';
      contextLine: string;
      body: string;
      inviteRole?: string;
      canAccept?: boolean;
      canReply: boolean;
    }
  | {
      kind: 'external';
      service: 'gcal' | 'github' | 'notion' | 'mcp';
      health: 'active' | 'degraded';
      reasonCode?: string;
      summary: string;
      fields: Array<{ key: string; value: string }>;
      ctaLabel: string;
      ctaPath: string;
    };

export type InboxItem = {
  id: string;
  channel: InboxChannel;
  priority: InboxPriority;
  initialStatus: InboxStatus;
  timeAgo: string;
  sortOrder: number;
  title: string;
  preview: string;
  workspaceName?: string;
  sender: {
    name: string;
    subtitle?: string;
    coworkerIds?: string[];
    initials?: string;
    service?: 'gcal' | 'github' | 'notion' | 'mcp';
  };
  sourceLink?: InboxSourceLink;
  payload: InboxPayload;
  /** True for user-dispatched local items created in this session. */
  custom?: boolean;
};

export type InboxReply = {
  id: string;
  author: string;
  text: string;
  at: string;
};

export const ALL_INBOX_CHANNELS: readonly InboxChannel[] = [
  'official',
  'coworker',
  'coworkers',
  'human',
  'external',
] as const;

export const CHANNEL_META: Record<
  InboxChannel,
  { label: string; shortLabel: string; description: string }
> = {
  official: {
    label: 'Official',
    shortLabel: 'Official',
    description: 'Product updates, welcome guides, billing & system notices',
  },
  coworker: {
    label: 'Coworker',
    shortLabel: 'Coworker',
    description: '1:1 approvals, MemTX proposals, drift abstentions & run summaries',
  },
  coworkers: {
    label: 'Coworkers',
    shortLabel: 'Crew',
    description: 'Crew disputes, dual-signed handoffs & topology checkpoints',
  },
  human: {
    label: 'People',
    shortLabel: 'People',
    description: 'Mentions, review requests, comments & workspace invitations',
  },
  external: {
    label: 'External',
    shortLabel: 'External',
    description: 'Connected services, OAuth health alerts & third-party webhooks',
  },
};

export const DEFAULT_VIEW_PREFS: InboxViewPrefs = {
  density: 'comfortable',
  groupByChannel: false,
  showArchived: false,
  unreadOnly: false,
  attentionOnly: false,
};

const VALID_CHANNELS = new Set<string>(ALL_INBOX_CHANNELS);
const VALID_STATUSES = new Set<string>(['unread', 'read', 'snoozed', 'archived']);
const VALID_DECISIONS = new Set<string>([
  'approved',
  'rejected',
  'resolved',
  'witness_requested',
  'reread_queued',
  'accepted',
]);

export function isInboxChannel(value: unknown): value is InboxChannel {
  return typeof value === 'string' && VALID_CHANNELS.has(value);
}

export function isInboxStatus(value: unknown): value is InboxStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value);
}

export function isInboxDecision(value: unknown): value is InboxDecision {
  return typeof value === 'string' && VALID_DECISIONS.has(value);
}

export function effectiveStatus(
  item: InboxItem,
  overrides: Readonly<Record<string, InboxStatus>>,
): InboxStatus {
  return overrides[item.id] ?? item.initialStatus;
}

export function filterInboxItems(
  items: readonly InboxItem[],
  overrides: Readonly<Record<string, InboxStatus>>,
  channels: ReadonlySet<InboxChannel>,
  prefs: InboxViewPrefs,
  query = '',
): InboxItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    const status = effectiveStatus(item, overrides);
    if (!prefs.showArchived && (status === 'archived' || status === 'snoozed')) {
      return false;
    }
    if (!channels.has(item.channel)) {
      return false;
    }
    if (prefs.unreadOnly && status !== 'unread') {
      return false;
    }
    if (prefs.attentionOnly && item.priority !== 'attention') {
      return false;
    }
    if (q) {
      const hay = `${item.title} ${item.preview} ${item.sender.name} ${item.workspaceName ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function groupInboxItems(
  items: readonly InboxItem[],
): Array<{ channel: InboxChannel; items: InboxItem[] }> {
  const groups: Array<{ channel: InboxChannel; items: InboxItem[] }> = [];
  for (const ch of ALL_INBOX_CHANNELS) {
    const matching = items.filter((i) => i.channel === ch);
    if (matching.length > 0) {
      groups.push({ channel: ch, items: matching });
    }
  }
  return groups;
}

export function countUnread(
  items: readonly InboxItem[],
  overrides: Readonly<Record<string, InboxStatus>>,
): number {
  let total = 0;
  for (const item of items) {
    if (effectiveStatus(item, overrides) === 'unread') total += 1;
  }
  return total;
}

export function countChannelItems(
  items: readonly InboxItem[],
  overrides: Readonly<Record<string, InboxStatus>>,
  showArchived: boolean,
): Record<InboxChannel, number> {
  const counts: Record<InboxChannel, number> = {
    official: 0,
    coworker: 0,
    coworkers: 0,
    human: 0,
    external: 0,
  };
  for (const item of items) {
    const st = effectiveStatus(item, overrides);
    if (!showArchived && (st === 'archived' || st === 'snoozed')) continue;
    counts[item.channel] += 1;
  }
  return counts;
}

export function nextItemAfterRemoval(
  visible: readonly InboxItem[],
  removingId: string,
): InboxItem | null {
  const idx = visible.findIndex((item) => item.id === removingId);
  if (idx === -1) return visible[0] ?? null;
  return visible[idx + 1] ?? visible[idx - 1] ?? null;
}
