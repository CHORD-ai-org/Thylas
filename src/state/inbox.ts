/**
 * Client-side Inbox store (`thylas:inbox:v1`).
 *
 * Keeps seed fixtures in `data/inbox.ts` untouched and layers user triage
 * overrides (read/unread/snoozed/archived), decisions, replies, view prefs,
 * and locally dispatched items cleanly on top with instant localStorage sync.
 */
import { useSyncExternalStore } from 'react';
import { INBOX_SEEDS, WHATS_NEW_INBOX_ITEM } from '../data/inbox';
import {
  ALL_INBOX_CHANNELS,
  DEFAULT_VIEW_PREFS,
  countUnread,
  effectiveStatus,
  isInboxChannel,
  isInboxDecision,
  isInboxStatus,
  type InboxChannel,
  type InboxDecision,
  type InboxItem,
  type InboxReply,
  type InboxStatus,
  type InboxViewPrefs,
} from '../lib/inbox';

const KEY = 'thylas:inbox:v1';

export type InboxStoreState = {
  overrides: Record<string, InboxStatus>;
  snoozeLabels: Record<string, string>;
  decisions: Record<string, InboxDecision>;
  replies: Record<string, InboxReply[]>;
  customItems: InboxItem[];
  channels: InboxChannel[];
  prefs: InboxViewPrefs;
  promoDismissed: boolean;
};

const EMPTY: InboxStoreState = {
  overrides: {},
  snoozeLabels: {},
  decisions: {},
  replies: {},
  customItems: [],
  channels: [...ALL_INBOX_CHANNELS],
  prefs: { ...DEFAULT_VIEW_PREFS },
  promoDismissed: false,
};

function read(): InboxStoreState {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return EMPTY;
    const p = parsed as Partial<InboxStoreState> & { version?: unknown };
    if (p.version !== 1) return EMPTY;

    const overrides: Record<string, InboxStatus> = {};
    if (p.overrides && typeof p.overrides === 'object') {
      for (const [k, v] of Object.entries(p.overrides)) {
        if (isInboxStatus(v)) overrides[k] = v;
      }
    }

    const snoozeLabels: Record<string, string> = {};
    if (p.snoozeLabels && typeof p.snoozeLabels === 'object') {
      for (const [k, v] of Object.entries(p.snoozeLabels)) {
        if (typeof v === 'string') snoozeLabels[k] = v;
      }
    }

    const decisions: Record<string, InboxDecision> = {};
    if (p.decisions && typeof p.decisions === 'object') {
      for (const [k, v] of Object.entries(p.decisions)) {
        if (isInboxDecision(v)) decisions[k] = v;
      }
    }

    const replies: Record<string, InboxReply[]> = {};
    if (p.replies && typeof p.replies === 'object') {
      for (const [k, arr] of Object.entries(p.replies)) {
        if (Array.isArray(arr)) {
          replies[k] = arr.filter(
            (r): r is InboxReply =>
              typeof r === 'object' &&
              r !== null &&
              typeof (r as InboxReply).id === 'string' &&
              typeof (r as InboxReply).text === 'string',
          );
        }
      }
    }

    const channels = Array.isArray(p.channels)
      ? p.channels.filter(isInboxChannel)
      : [...ALL_INBOX_CHANNELS];

    const rawPrefs = (p.prefs ?? {}) as Partial<InboxViewPrefs>;
    const prefs: InboxViewPrefs = {
      density: rawPrefs.density === 'compact' ? 'compact' : 'comfortable',
      groupByChannel: rawPrefs.groupByChannel === true,
      showArchived: rawPrefs.showArchived === true,
      unreadOnly: rawPrefs.unreadOnly === true,
      attentionOnly: rawPrefs.attentionOnly === true,
    };

    const customItems = Array.isArray(p.customItems)
      ? p.customItems.filter(
          (item): item is InboxItem =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as InboxItem).id === 'string' &&
            isInboxChannel((item as InboxItem).channel),
        )
      : [];

    return {
      overrides,
      snoozeLabels,
      decisions,
      replies,
      customItems,
      channels: channels.length > 0 ? channels : [...ALL_INBOX_CHANNELS],
      prefs,
      promoDismissed: p.promoDismissed === true,
    };
  } catch {
    return EMPTY;
  }
}

let snapshot: InboxStoreState = read();
const listeners = new Set<() => void>();

function commit(next: InboxStoreState): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, ...snapshot }));
    } catch {
      /* storage quota: keep working in memory */
    }
  }
  for (const fn of listeners) fn();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): InboxStoreState => snapshot;

export function useInbox(): InboxStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/* ---- Reads ---- */

export function allInboxItems(state: InboxStoreState = snapshot): InboxItem[] {
  return [...state.customItems, ...INBOX_SEEDS];
}

export function getInboxItem(id: string | undefined, state: InboxStoreState = snapshot): InboxItem | undefined {
  if (!id) return undefined;
  if (id === WHATS_NEW_INBOX_ITEM.id) return WHATS_NEW_INBOX_ITEM;
  return allInboxItems(state).find((item) => item.id === id);
}

export function unreadInboxCount(state: InboxStoreState = snapshot): number {
  return countUnread(allInboxItems(state), state.overrides);
}

export function statusOfItem(item: InboxItem, state: InboxStoreState = snapshot): InboxStatus {
  return effectiveStatus(item, state.overrides);
}

/* ---- Mutations ---- */

export function setItemStatus(id: string, status: InboxStatus, snoozeLabel?: string): InboxStatus {
  const item = getInboxItem(id);
  const prevStatus = item ? effectiveStatus(item, snapshot.overrides) : 'read';
  const nextOverrides = { ...snapshot.overrides, [id]: status };
  const nextSnooze = { ...snapshot.snoozeLabels };
  if (status === 'snoozed' && snoozeLabel) nextSnooze[id] = snoozeLabel;
  else delete nextSnooze[id];
  commit({ ...snapshot, overrides: nextOverrides, snoozeLabels: nextSnooze });
  return prevStatus;
}

export function markItemRead(id: string): void {
  const item = getInboxItem(id);
  if (!item || item.id === WHATS_NEW_INBOX_ITEM.id) return;
  if (effectiveStatus(item, snapshot.overrides) !== 'unread') return;
  setItemStatus(id, 'read');
}

export function toggleItemUnread(id: string): InboxStatus {
  const item = getInboxItem(id);
  if (!item) return 'read';
  const current = effectiveStatus(item, snapshot.overrides);
  const next: InboxStatus = current === 'unread' ? 'read' : 'unread';
  setItemStatus(id, next);
  return next;
}

export function markAllInboxRead(): number {
  let changed = 0;
  const nextOverrides = { ...snapshot.overrides };
  for (const item of allInboxItems(snapshot)) {
    if (effectiveStatus(item, snapshot.overrides) === 'unread') {
      nextOverrides[item.id] = 'read';
      changed += 1;
    }
  }
  if (changed > 0) commit({ ...snapshot, overrides: nextOverrides });
  return changed;
}

export function archiveAllReadItems(): { count: number; previous: Record<string, InboxStatus> } {
  const previous = { ...snapshot.overrides };
  let count = 0;
  const nextOverrides = { ...snapshot.overrides };
  for (const item of allInboxItems(snapshot)) {
    if (effectiveStatus(item, snapshot.overrides) === 'read') {
      nextOverrides[item.id] = 'archived';
      count += 1;
    }
  }
  if (count > 0) commit({ ...snapshot, overrides: nextOverrides });
  return { count, previous };
}

export function restoreOverrides(previous: Record<string, InboxStatus>): void {
  commit({ ...snapshot, overrides: { ...previous } });
}

export function recordInboxDecision(id: string, decision: InboxDecision): InboxDecision | undefined {
  const prev = snapshot.decisions[id];
  commit({
    ...snapshot,
    decisions: { ...snapshot.decisions, [id]: decision },
  });
  return prev;
}

export function clearInboxDecision(id: string): void {
  if (!(id in snapshot.decisions)) return;
  const next = { ...snapshot.decisions };
  delete next[id];
  commit({ ...snapshot, decisions: next });
}

export function addInboxReply(id: string, text: string): InboxReply | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const reply: InboxReply = {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: 'You',
    text: trimmed,
    at: 'just now',
  };
  commit({
    ...snapshot,
    replies: {
      ...snapshot.replies,
      [id]: [...(snapshot.replies[id] ?? []), reply],
    },
  });
  return reply;
}

export function dispatchInboxNote(input: {
  channel: 'coworker' | 'coworkers' | 'human';
  recipient: string;
  coworkerIds?: string[];
  initials?: string;
  subject: string;
  body: string;
}): InboxItem {
  const id = `ib-local-${Date.now()}`;
  const trimmedBody = input.body.trim();
  const title = input.subject.trim() || input.recipient;

  const payload: InboxItem['payload'] =
    input.channel === 'coworker'
      ? {
          kind: 'coworker',
          scope: 'Local dispatch · simulated',
          summary: trimmedBody,
          canReply: true,
        }
      : input.channel === 'coworkers'
        ? {
            kind: 'coworkers',
            topology: 'Dispatched Crew Brief',
            primitive: 'Digest',
            summary: trimmedBody,
            trace: [
              {
                id: `tr-${Date.now()}`,
                category: 'coworker',
                action: 'coworker.delegate',
                status: 'done',
                label: 'Dispatched brief',
                target: input.recipient,
                durationMs: 200,
              },
            ],
          }
        : {
            kind: 'human',
            contextLine: `Direct note · ${input.recipient}`,
            body: `“${trimmedBody}”`,
            canReply: true,
          };

  const created: InboxItem = {
    id,
    channel: input.channel,
    priority: 'normal',
    initialStatus: 'read',
    timeAgo: 'now',
    sortOrder: 1,
    title,
    preview: trimmedBody.slice(0, 72),
    workspaceName: 'Personal',
    sender: {
      name: input.recipient,
      subtitle: 'Dispatched from Inbox',
      ...(input.coworkerIds ? { coworkerIds: input.coworkerIds } : {}),
      ...(input.initials ? { initials: input.initials } : {}),
    },
    payload,
    custom: true,
  };

  commit({
    ...snapshot,
    customItems: [created, ...snapshot.customItems],
    channels: snapshot.channels.includes(input.channel)
      ? snapshot.channels
      : [...snapshot.channels, input.channel],
  });
  return created;
}

export function toggleInboxChannel(channel: InboxChannel): void {
  const has = snapshot.channels.includes(channel);
  if (has && snapshot.channels.length === 1) return;
  const next = has
    ? snapshot.channels.filter((c) => c !== channel)
    : [...snapshot.channels, channel];
  commit({ ...snapshot, channels: next });
}

export function setInboxChannels(channels: InboxChannel[]): void {
  commit({
    ...snapshot,
    channels: channels.length > 0 ? [...channels] : [...ALL_INBOX_CHANNELS],
  });
}

export function setInboxPref<K extends keyof InboxViewPrefs>(key: K, value: InboxViewPrefs[K]): void {
  commit({
    ...snapshot,
    prefs: { ...snapshot.prefs, [key]: value },
  });
}

export function setPromoDismissed(dismissed: boolean): void {
  commit({ ...snapshot, promoDismissed: dismissed });
}

export function resetInboxStore(): void {
  commit({
    overrides: {},
    snoozeLabels: {},
    decisions: {},
    replies: {},
    customItems: [],
    channels: [...ALL_INBOX_CHANNELS],
    prefs: { ...DEFAULT_VIEW_PREFS },
    promoDismissed: false,
  });
}
