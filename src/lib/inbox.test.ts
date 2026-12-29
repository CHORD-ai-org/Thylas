import { describe, expect, it } from 'vitest';
import {
  ALL_INBOX_CHANNELS,
  DEFAULT_VIEW_PREFS,
  countChannelItems,
  countUnread,
  effectiveStatus,
  filterInboxItems,
  groupInboxItems,
  nextItemAfterRemoval,
  type InboxItem,
} from './inbox';

const mk = (id: string, overrides: Partial<InboxItem> = {}): InboxItem => ({
  id,
  channel: 'coworker',
  priority: 'normal',
  initialStatus: 'unread',
  timeAgo: '5m',
  sortOrder: 1,
  title: `Item ${id}`,
  preview: `Preview ${id}`,
  sender: { name: `Sender ${id}` },
  payload: {
    kind: 'coworker',
    scope: 'Research',
    summary: 'Summary',
  },
  ...overrides,
});

describe('inbox pure helpers', () => {
  const items: InboxItem[] = [
    mk('a', { channel: 'official', initialStatus: 'read' }),
    mk('b', { channel: 'coworker', priority: 'attention', initialStatus: 'unread' }),
    mk('c', { channel: 'coworkers', initialStatus: 'unread' }),
    mk('d', { channel: 'human', initialStatus: 'read' }),
    mk('e', { channel: 'external', priority: 'attention', initialStatus: 'unread' }),
  ];

  it('computes effective status with overrides taking precedence', () => {
    expect(effectiveStatus(items[0]!, {})).toBe('read');
    expect(effectiveStatus(items[0]!, { a: 'archived' })).toBe('archived');
  });

  it('counts unread items accurately across overrides', () => {
    expect(countUnread(items, {})).toBe(3);
    expect(countUnread(items, { b: 'read', e: 'archived' })).toBe(1);
  });

  it('filters by channel, archived, unreadOnly, attentionOnly, and query', () => {
    const all = new Set(ALL_INBOX_CHANNELS);
    expect(filterInboxItems(items, { d: 'archived', c: 'snoozed' }, all, DEFAULT_VIEW_PREFS).map((i) => i.id)).toEqual([
      'a',
      'b',
      'e',
    ]);
    expect(
      filterInboxItems(items, { d: 'archived' }, all, { ...DEFAULT_VIEW_PREFS, showArchived: true }).map((i) => i.id),
    ).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(
      filterInboxItems(items, {}, new Set(['coworker', 'external']), DEFAULT_VIEW_PREFS).map((i) => i.id),
    ).toEqual(['b', 'e']);
    expect(
      filterInboxItems(items, {}, all, { ...DEFAULT_VIEW_PREFS, attentionOnly: true }).map((i) => i.id),
    ).toEqual(['b', 'e']);
    expect(
      filterInboxItems(items, {}, all, { ...DEFAULT_VIEW_PREFS, unreadOnly: true }).map((i) => i.id),
    ).toEqual(['b', 'c', 'e']);
    expect(filterInboxItems(items, {}, all, DEFAULT_VIEW_PREFS, 'item d').map((i) => i.id)).toEqual(['d']);
  });

  it('groups items in canonical 5-channel order omitting empty channels', () => {
    const grouped = groupInboxItems([items[4]!, items[1]!, items[0]!]);
    expect(grouped.map((g) => g.channel)).toEqual(['official', 'coworker', 'external']);
  });

  it('counts visible items per channel', () => {
    const counts = countChannelItems(items, { a: 'archived' }, false);
    expect(counts.official).toBe(0);
    expect(counts.coworker).toBe(1);
    expect(counts.external).toBe(1);
  });

  it('picks the next sibling after removing an item, falling back to previous', () => {
    expect(nextItemAfterRemoval(items, 'b')?.id).toBe('c');
    expect(nextItemAfterRemoval(items, 'e')?.id).toBe('d');
    expect(nextItemAfterRemoval([items[0]!], 'a')).toBeNull();
  });
});
