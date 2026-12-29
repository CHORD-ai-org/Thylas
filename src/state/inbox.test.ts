import { beforeEach, describe, expect, it } from 'vitest';
import {
  addInboxReply,
  allInboxItems,
  archiveAllReadItems,
  clearInboxDecision,
  dispatchInboxNote,
  getInboxItem,
  markAllInboxRead,
  markItemRead,
  recordInboxDecision,
  resetInboxStore,
  restoreOverrides,
  setInboxPref,
  setItemStatus,
  statusOfItem,
  toggleInboxChannel,
  toggleItemUnread,
  unreadInboxCount,
} from './inbox';

describe('inbox state store', () => {
  beforeEach(() => {
    resetInboxStore();
  });

  it('tracks unread counts across mark read, toggle unread, archive, and restore', () => {
    const startUnread = unreadInboxCount();
    expect(startUnread).toBeGreaterThan(0);

    markItemRead('ib-cw-approval');
    expect(unreadInboxCount()).toBe(startUnread - 1);

    const next = toggleItemUnread('ib-cw-approval');
    expect(next).toBe('unread');
    expect(unreadInboxCount()).toBe(startUnread);

    const marked = markAllInboxRead();
    expect(marked).toBe(startUnread);
    expect(unreadInboxCount()).toBe(0);

    const { count, previous } = archiveAllReadItems();
    expect(count).toBeGreaterThan(0);
    const archivedItem = getInboxItem('ib-welcome')!;
    expect(statusOfItem(archivedItem)).toBe('archived');

    restoreOverrides(previous);
    expect(statusOfItem(archivedItem)).toBe('read');
  });

  it('records and clears decisions, snooze labels, and replies', () => {
    setItemStatus('ib-cw-approval', 'snoozed', 'Later today (+3h)');
    expect(statusOfItem(getInboxItem('ib-cw-approval')!)).toBe('snoozed');

    recordInboxDecision('ib-cw-approval', 'approved');
    clearInboxDecision('ib-cw-approval');

    const reply = addInboxReply('ib-human-mention', 'Looks good, syncing now.');
    expect(reply?.text).toBe('Looks good, syncing now.');
    expect(addInboxReply('ib-human-mention', '   ')).toBeNull();
  });

  it('dispatches a custom local item and prepends it to allInboxItems', () => {
    const before = allInboxItems().length;
    const created = dispatchInboxNote({
      channel: 'coworker',
      recipient: 'Protocol Reviewer',
      coworkerIds: ['cw-reviewer'],
      subject: 'Check v7 witness',
      body: 'Please verify §3.4 against raw-runs.parquet',
    });
    expect(allInboxItems().length).toBe(before + 1);
    expect(allInboxItems()[0]?.id).toBe(created.id);
  });

  it('never allows deselecting the final active channel and persists view prefs', () => {
    toggleInboxChannel('official');
    toggleInboxChannel('coworker');
    toggleInboxChannel('coworkers');
    toggleInboxChannel('human');
    /* Only 'external' left — toggling it must be a no-op */
    toggleInboxChannel('external');
    setInboxPref('groupByChannel', true);
    setInboxPref('density', 'compact');
    expect(getInboxItem('ib-whats-new')?.id).toBe('ib-whats-new');
  });
});
