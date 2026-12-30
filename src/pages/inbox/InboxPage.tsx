import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import {
  IconCheck,
  IconClose,
  IconMore,
  IconPencil,
  IconSettings,
} from '../../components/icons';
import { WHATS_NEW_INBOX_ITEM } from '../../data/inbox';
import {
  ALL_INBOX_CHANNELS,
  CHANNEL_META,
  countChannelItems,
  filterInboxItems,
  groupInboxItems,
  nextItemAfterRemoval,
  type InboxChannel,
  type InboxDecision,
  type InboxItem,
} from '../../lib/inbox';
import { routes } from '../../lib/routes';
import {
  addInboxReply,
  allInboxItems,
  archiveAllReadItems,
  clearInboxDecision,
  dispatchInboxNote,
  markAllInboxRead,
  markItemRead,
  recordInboxDecision,
  resetInboxStore,
  restoreOverrides,
  setInboxChannels,
  setInboxPref,
  setItemStatus,
  setPromoDismissed,
  statusOfItem,
  toggleInboxChannel,
  toggleItemUnread,
  unreadInboxCount,
  useInbox,
} from '../../state/inbox';
import { pushToast } from '../../state/toast';
import { InboxAvatar, ThylasEmblem } from './InboxAvatar';
import { InboxDetail } from './InboxDetail';
import {
  InboxDispatchDialog,
  InboxFilterPopover,
  InboxOverflowMenu,
} from './InboxPopovers';
import s from './inbox.module.css';

export function InboxPage() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const inbox = useInbox();

  const [filterPos, setFilterPos] = useState<{ top: number; left: number } | null>(null);
  const [overflowPos, setOverflowPos] = useState<{ top: number; left: number } | null>(null);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);

  const filterOpen = filterPos !== null;
  const overflowOpen = overflowPos !== null;

  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterPopRef = useRef<HTMLDivElement>(null);
  const overflowBtnRef = useRef<HTMLButtonElement>(null);
  const overflowPopRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const openFilterPopover = () => {
    setOverflowPos(null);
    const rect = filterBtnRef.current?.getBoundingClientRect();
    const left = rect
      ? Math.max(12, Math.min(rect.left - 180, window.innerWidth - 540))
      : 240;
    const top = rect ? rect.bottom + 8 : 56;
    setFilterPos({ top, left });
  };

  const openOverflowPopover = () => {
    setFilterPos(null);
    const rect = overflowBtnRef.current?.getBoundingClientRect();
    const left = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - 220)) : 240;
    const top = rect ? rect.bottom + 6 : 54;
    setOverflowPos({ top, left });
  };

  const allItems = useMemo(() => allInboxItems(inbox), [inbox]);
  const channelSet = useMemo(() => new Set<InboxChannel>(inbox.channels), [inbox.channels]);

  const visibleItems = useMemo(
    () => filterInboxItems(allItems, inbox.overrides, channelSet, inbox.prefs),
    [allItems, inbox.overrides, channelSet, inbox.prefs],
  );

  const groupedItems = useMemo(
    () => (inbox.prefs.groupByChannel ? groupInboxItems(visibleItems) : null),
    [inbox.prefs.groupByChannel, visibleItems],
  );

  const channelCounts = useMemo(
    () => countChannelItems(allItems, inbox.overrides, inbox.prefs.showArchived),
    [allItems, inbox.overrides, inbox.prefs.showArchived],
  );

  const unreadCount = useMemo(() => unreadInboxCount(inbox), [inbox]);

  /* Resolve active item from URL param (D10: URL is location truth). */
  const selectedItem: InboxItem | undefined = useMemo(() => {
    if (itemId === WHATS_NEW_INBOX_ITEM.id) return WHATS_NEW_INBOX_ITEM;
    if (itemId) {
      const exact = allItems.find((i) => i.id === itemId);
      if (exact) return exact;
    }
    return visibleItems[0];
  }, [itemId, allItems, visibleItems]);

  /* Close floating menus on outside pointerdown */
  useEffect(() => {
    if (!filterOpen && !overflowOpen && !snoozeOpen) return undefined;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        filterOpen &&
        !filterPopRef.current?.contains(target) &&
        !filterBtnRef.current?.contains(target)
      ) {
        setFilterPos(null);
      }
      if (
        overflowOpen &&
        !overflowPopRef.current?.contains(target) &&
        !overflowBtnRef.current?.contains(target)
      ) {
        setOverflowPos(null);
      }
      if (snoozeOpen) {
        const el = e.target as HTMLElement | null;
        if (!el?.closest(`.${s.snoozeAnchor}`)) setSnoozeOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [filterOpen, overflowOpen, snoozeOpen]);

  const openItem = (id: string) => {
    if (id !== WHATS_NEW_INBOX_ITEM.id) markItemRead(id);
    setSnoozeOpen(false);
    navigate(routes.inboxItem(id));
  };

  const handleArchive = () => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_INBOX_ITEM.id) return;
    const next = nextItemAfterRemoval(visibleItems, selectedItem.id);
    const prevStatus = setItemStatus(selectedItem.id, 'archived');
    setSnoozeOpen(false);
    if (next) navigate(routes.inboxItem(next.id), { replace: true });
    else navigate(routes.inbox(), { replace: true });

    pushToast({
      message: `Archived “${selectedItem.title}”`,
      tone: 'plain',
      action: {
        label: 'Undo',
        onClick: () => {
          setItemStatus(selectedItem.id, prevStatus);
          navigate(routes.inboxItem(selectedItem.id));
        },
      },
    });
  };

  const handleSnooze = (label: string) => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_INBOX_ITEM.id) return;
    const next = nextItemAfterRemoval(visibleItems, selectedItem.id);
    const prevStatus = setItemStatus(selectedItem.id, 'snoozed', label);
    setSnoozeOpen(false);
    if (next) navigate(routes.inboxItem(next.id), { replace: true });
    else navigate(routes.inbox(), { replace: true });

    pushToast({
      message: `Snoozed until ${label}`,
      tone: 'plain',
      action: {
        label: 'Undo',
        onClick: () => {
          setItemStatus(selectedItem.id, prevStatus);
          navigate(routes.inboxItem(selectedItem.id));
        },
      },
    });
  };

  const handleToggleUnread = () => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_INBOX_ITEM.id) return;
    const nextStatus = toggleItemUnread(selectedItem.id);
    pushToast({
      message: nextStatus === 'unread' ? 'Marked as unread' : 'Marked as read',
      tone: 'plain',
    });
  };

  const handleDecision = (decision: InboxDecision) => {
    if (!selectedItem) return;
    recordInboxDecision(selectedItem.id, decision);
    pushToast({
      message: `Updated “${selectedItem.title}”`,
      detail: 'Recorded locally in this browser',
      tone: decision === 'rejected' ? 'warn' : 'ok',
      action: {
        label: 'Undo',
        onClick: () => clearInboxDecision(selectedItem.id),
      },
    });
  };

  const handleReply = (text: string) => {
    if (!selectedItem) return;
    const rep = addInboxReply(selectedItem.id, text);
    if (rep) {
      pushToast({ message: `Reply logged to ${selectedItem.sender.name}`, tone: 'ok' });
    }
  };

  const handleMarkAllRead = () => {
    setOverflowPos(null);
    const n = markAllInboxRead();
    pushToast({
      message: n > 0 ? `Marked ${n} item${n === 1 ? '' : 's'} as read` : 'Everything is already read',
      tone: 'plain',
    });
  };

  const handleArchiveAllRead = () => {
    setOverflowPos(null);
    const { count, previous } = archiveAllReadItems();
    if (count === 0) {
      pushToast({ message: 'No read items to archive', tone: 'plain' });
      return;
    }
    pushToast({
      message: `Archived ${count} read item${count === 1 ? '' : 's'}`,
      tone: 'plain',
      action: {
        label: 'Undo',
        onClick: () => restoreOverrides(previous),
      },
    });
  };

  /* Linear-grade keyboard triage: J/K, E, H, U, F, C, R, Esc */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        if (e.key === 'Escape') {
          setFilterPos(null);
          setOverflowPos(null);
          setSnoozeOpen(false);
          target.blur();
        }
        return;
      }

      if (dispatchOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setFilterPos(null);
        setOverflowPos(null);
        setSnoozeOpen(false);
      } else if (key === 'f') {
        e.preventDefault();
        if (filterOpen) setFilterPos(null);
        else openFilterPopover();
      } else if (key === 'c') {
        e.preventDefault();
        setDispatchOpen(true);
      } else if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        const curIdx = visibleItems.findIndex((i) => i.id === selectedItem?.id);
        const next = visibleItems[Math.min(visibleItems.length - 1, Math.max(0, curIdx + 1))];
        if (next) openItem(next.id);
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = visibleItems.findIndex((i) => i.id === selectedItem?.id);
        const prev = visibleItems[Math.max(0, curIdx - 1)];
        if (prev) openItem(prev.id);
      } else if (key === 'e') {
        e.preventDefault();
        handleArchive();
      } else if (key === 'h') {
        e.preventDefault();
        setSnoozeOpen((v) => !v);
      } else if (key === 'u') {
        e.preventDefault();
        handleToggleUnread();
      } else if (key === 'r' && replyInputRef.current) {
        e.preventDefault();
        replyInputRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (channelSet.size < ALL_INBOX_CHANNELS.length) {
      parts.push(Array.from(channelSet).map((c) => CHANNEL_META[c].shortLabel).join(' · '));
    }
    if (inbox.prefs.unreadOnly) parts.push('Unread');
    if (inbox.prefs.attentionOnly) parts.push('Needs decision');
    if (inbox.prefs.showArchived) parts.push('+ Archived');
    return parts.join(' · ');
  }, [channelSet, inbox.prefs]);

  const clearFilters = () => {
    setInboxChannels([...ALL_INBOX_CHANNELS]);
    setInboxPref('unreadOnly', false);
    setInboxPref('attentionOnly', false);
    setInboxPref('showArchived', false);
  };

  const renderQueueRow = (item: InboxItem) => {
    const st = statusOfItem(item, inbox);
    const isUnread = st === 'unread';
    const isSelected = selectedItem?.id === item.id;
    const isCompact = inbox.prefs.density === 'compact';

    return (
      <li key={item.id}>
        <button
          type="button"
          role="option"
          aria-selected={isSelected}
          className={[
            s.queueRow,
            isSelected ? s.queueRowSelected : '',
            isUnread ? s.queueRowUnread : '',
            isCompact ? s.queueRowCompact : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => openItem(item.id)}
        >
          <InboxAvatar item={item} size={isCompact ? 24 : 28} />
          <span className={s.rowBody}>
            <span className={s.rowTop}>
              <span className={s.rowTitle}>{item.title}</span>
              <span className={s.rowTime}>{item.timeAgo}</span>
            </span>
            {!isCompact ? (
              <span className={s.rowPreviewRow}>
                <span className={s.rowPreview}>{item.preview}</span>
                {isUnread ? <span className={s.unreadDot} aria-label="Unread" /> : null}
              </span>
            ) : null}
          </span>
          {isCompact && isUnread ? <span className={s.unreadDot} aria-label="Unread" /> : null}
        </button>
      </li>
    );
  };

  return (
    <div className={s.page} data-inbox-page>
      {/* Left Pane: Inbox Queue */}
      <aside className={s.listPane} aria-label="Inbox queue">
        <header className={s.paneHeader}>
          <div className={s.inboxTitleRow}>
            <h1 className={s.inboxTitle}>Inbox</h1>
            {unreadCount > 0 ? <span className={s.unreadCount}>{unreadCount}</span> : null}
            <button
              ref={overflowBtnRef}
              type="button"
              className={[s.iconBtn, overflowOpen ? s.iconBtnActive : ''].filter(Boolean).join(' ')}
              aria-label="Inbox actions"
              aria-expanded={overflowOpen}
              onClick={() => (overflowOpen ? setOverflowPos(null) : openOverflowPopover())}
            >
              <IconMore size={15} />
            </button>
          </div>

          <div className={s.headerActions}>
            <button
              type="button"
              className={s.iconBtn}
              title="Mark all read"
              aria-label="Mark all read"
              onClick={handleMarkAllRead}
            >
              <IconCheck size={14} />
            </button>

            <button
              ref={filterBtnRef}
              type="button"
              className={[s.iconBtn, filterOpen || activeFilterSummary ? s.iconBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              title="Filter Inbox (F)"
              aria-label="Filter Inbox"
              aria-expanded={filterOpen}
              onClick={() => (filterOpen ? setFilterPos(null) : openFilterPopover())}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2 3.5h10M3.8 7h6.4M5.6 10.5h2.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
              </svg>
            </button>

            <button
              type="button"
              className={[s.iconBtn, inbox.prefs.groupByChannel ? s.iconBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              title={inbox.prefs.groupByChannel ? 'Flat list' : 'Group by source'}
              aria-label="Toggle group by source"
              onClick={() => setInboxPref('groupByChannel', !inbox.prefs.groupByChannel)}
            >
              <IconSettings size={14} />
            </button>

            <button
              type="button"
              className={s.composeBtn}
              title="New dispatch (C)"
              aria-label="New dispatch"
              onClick={() => setDispatchOpen(true)}
            >
              <IconPencil size={13} />
            </button>
          </div>
        </header>

        {activeFilterSummary ? (
          <div className={s.activeFilterBar}>
            <span className={s.activeFilterText}>{activeFilterSummary}</span>
            <button type="button" className={s.activeFilterClear} onClick={clearFilters}>
              Clear
            </button>
          </div>
        ) : null}

        <div className={s.listScroll}>
          {visibleItems.length === 0 ? (
            <div className={s.emptyQueue}>
              <p>Nothing waiting here.</p>
              <div className={s.emptyActions}>
                {activeFilterSummary ? (
                  <button type="button" className={s.emptyBtn} onClick={clearFilters}>
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    className={s.emptyBtn}
                    onClick={() => {
                      resetInboxStore();
                      pushToast({ message: 'Restored sample inbox', tone: 'plain' });
                    }}
                  >
                    Restore samples
                  </button>
                )}
              </div>
            </div>
          ) : groupedItems ? (
            <div className={s.groupedList}>
              {groupedItems.map((grp) => (
                <div key={grp.channel} className={s.groupSection}>
                  <div className={s.groupHeading}>
                    <span>{CHANNEL_META[grp.channel].label}</span>
                    <span className={s.groupCount}>{grp.items.length}</span>
                  </div>
                  <ul className={s.queueList} role="listbox" aria-label={CHANNEL_META[grp.channel].label}>
                    {grp.items.map(renderQueueRow)}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className={s.queueList} role="listbox" aria-label="Inbox messages">
              {visibleItems.map(renderQueueRow)}
            </ul>
          )}
        </div>

        {/* Bottom pinned card ("What's new in Thylas") */}
        {!inbox.promoDismissed ? (
          <div className={s.promoSlot}>
            <div className={s.promoCard}>
              <button
                type="button"
                className={s.promoClose}
                aria-label="Dismiss What's new"
                onClick={() => setPromoDismissed(true)}
              >
                <IconClose size={12} />
              </button>
              <button
                type="button"
                className={s.promoTrigger}
                onClick={() => openItem(WHATS_NEW_INBOX_ITEM.id)}
              >
                <svg className={s.promoArt} viewBox="0 0 240 84" fill="none" aria-hidden>
                  <line x1="0" y1="42" x2="240" y2="42" stroke="var(--ink)" strokeOpacity="0.06" />
                  <line x1="120" y1="0" x2="120" y2="84" stroke="var(--ink)" strokeOpacity="0.06" />
                  <circle cx="52" cy="42" r="30" stroke="var(--ink)" strokeOpacity="0.14" strokeWidth="1" />
                  <circle cx="120" cy="42" r="30" stroke="var(--ink)" strokeOpacity="0.46" strokeWidth="1.2" />
                  <line x1="97" y1="29" x2="133" y2="65" stroke="var(--ink)" strokeOpacity="0.46" strokeWidth="1.2" />
                  <line x1="104" y1="22" x2="141" y2="59" stroke="var(--ink)" strokeOpacity="0.46" strokeWidth="1.2" />
                  <line x1="112" y1="16" x2="146" y2="50" stroke="var(--ink)" strokeOpacity="0.46" strokeWidth="1.2" />
                  <ellipse cx="176" cy="42" rx="17" ry="30" stroke="var(--ink)" strokeOpacity="0.2" strokeWidth="1" />
                  <ellipse cx="203" cy="42" rx="17" ry="30" stroke="var(--ink)" strokeOpacity="0.13" strokeWidth="1" />
                </svg>
                <div className={s.promoText}>
                  <span className={s.promoTitle}>What&apos;s new in Thylas</span>
                  <span className={s.promoSub}>One place to plan, delegate, and review</span>
                </div>
              </button>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Right Pane: Reading & Action Stage */}
      {selectedItem ? (
        <InboxDetail
          key={selectedItem.id}
          item={selectedItem}
          status={statusOfItem(selectedItem, inbox)}
          snoozeLabel={inbox.snoozeLabels[selectedItem.id]}
          decision={inbox.decisions[selectedItem.id]}
          replies={inbox.replies[selectedItem.id] ?? []}
          snoozeOpen={snoozeOpen}
          replyInputRef={replyInputRef}
          onToggleSnoozeMenu={() => setSnoozeOpen((v) => !v)}
          onSnooze={handleSnooze}
          onArchive={handleArchive}
          onToggleUnread={handleToggleUnread}
          onDecision={handleDecision}
          onClearDecision={() => {
            clearInboxDecision(selectedItem.id);
            pushToast({ message: 'Decision undone', tone: 'plain' });
          }}
          onReply={handleReply}
        />
      ) : (
        <section className={s.detailPane} aria-label="Inbox zero">
          <div className={s.emptyStage}>
            <ThylasEmblem size={44} />
            <h2 className={s.emptyStageTitle}>Inbox zero</h2>
            <p className={s.emptyStageSub}>Everything across all five channels is settled.</p>
            <div className={s.emptyActions}>
              <button
                type="button"
                className={s.btnQuiet}
                onClick={() => setInboxPref('showArchived', true)}
              >
                Show archived
              </button>
              <button
                type="button"
                className={s.btnSolid}
                onClick={() => {
                  resetInboxStore();
                  pushToast({ message: 'Restored sample inbox', tone: 'plain' });
                }}
              >
                Restore samples
              </button>
            </div>
          </div>
        </section>
      )}

      {overflowPos
        ? createPortal(
            <div
              ref={overflowPopRef}
              className={s.overflowAnchor}
              style={{ top: overflowPos.top, left: overflowPos.left }}
            >
              <InboxOverflowMenu
                onMarkAllRead={handleMarkAllRead}
                onArchiveAllRead={handleArchiveAllRead}
                onReset={() => {
                  setOverflowPos(null);
                  resetInboxStore();
                  pushToast({ message: 'Restored sample inbox', tone: 'plain' });
                }}
              />
            </div>,
            document.body,
          )
        : null}

      {filterPos
        ? createPortal(
            <div ref={filterPopRef}>
              <InboxFilterPopover
                anchor={filterPos}
                selectedChannels={channelSet}
                channelCounts={channelCounts}
                prefs={inbox.prefs}
                onToggleChannel={toggleInboxChannel}
                onSelectAllChannels={() => setInboxChannels([...ALL_INBOX_CHANNELS])}
                onTogglePref={setInboxPref}
                onClose={() => setFilterPos(null)}
              />
            </div>,
            document.body,
          )
        : null}

      {dispatchOpen
        ? createPortal(
            <InboxDispatchDialog
              onDispatch={(input) => {
                const created = dispatchInboxNote(input);
                navigate(routes.inboxItem(created.id));
                pushToast({ message: `Dispatched to ${created.sender.name}`, tone: 'ok' });
              }}
              onClose={() => setDispatchOpen(false)}
            />,
            document.body,
          )
        : null}
    </div>
  );
}
