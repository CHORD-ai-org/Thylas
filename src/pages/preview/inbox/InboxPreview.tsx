import { useEffect, useMemo, useRef, useState } from 'react';
import { CoworkerCotTimeline } from '../../../components/cot/CoworkerCotTimeline';
import type { CotLocale } from '../../../components/cot/types';
import {
  IconArrow,
  IconBranch,
  IconCheck,
  IconClose,
  IconCoworker,
  IconLink,
  IconMore,
  IconOverview,
  IconPencil,
  IconSettings,
  IconSparkle,
} from '../../../components/icons';
import { CascadingMenu, type CascadeGroup } from '../craft/CascadingMenu';
import { CraftKbd } from '../craft/CraftKbd';
import { CHANNEL_LABEL, INBOX_ITEMS, WHATS_NEW_ITEM } from './fixtures';
import { InboxAvatar } from './InboxAvatar';
import type { InboxChannel, InboxItem, InboxState } from './types';
import s from './inbox-preview.module.css';

const ALL_CHANNELS: InboxChannel[] = ['official', 'coworker', 'coworkers', 'human', 'external'];

function ChannelFilterIcon({ ch }: { ch: InboxChannel }) {
  if (ch === 'official') return <IconSparkle size={14} />;
  if (ch === 'coworker') return <IconCoworker size={14} />;
  if (ch === 'coworkers') return <IconBranch size={14} />;
  if (ch === 'external') return <IconLink size={14} />;
  return <IconOverview size={14} />;
}

export function InboxPreview() {
  const [locale, setLocale] = useState<CotLocale>('zh');
  const [states, setStates] = useState<Record<string, InboxState>>(() =>
    Object.fromEntries(INBOX_ITEMS.map((item) => [item.id, item.initialState])),
  );
  const [selectedId, setSelectedId] = useState<string>(INBOX_ITEMS[0]!.id);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedChannels, setSelectedChannels] = useState<Set<string>>(
    () => new Set(ALL_CHANNELS),
  );
  const [showArchived, setShowArchived] = useState(false);
  const [promoVisible, setPromoVisible] = useState(true);
  const [approvals, setApprovals] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [replyDraft, setReplyDraft] = useState('');
  const [replies, setReplies] = useState<Record<string, string[]>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const replyRef = useRef<HTMLInputElement>(null);
  const filterWrapRef = useRef<HTMLDivElement>(null);

  const visibleItems = useMemo(
    () =>
      INBOX_ITEMS.filter((item) => {
        const st = states[item.id] ?? item.initialState;
        if (!showArchived && (st === 'archived' || st === 'snoozed')) return false;
        return selectedChannels.has(item.channel);
      }),
    [states, showArchived, selectedChannels],
  );

  const selectedItem: InboxItem | undefined =
    selectedId === WHATS_NEW_ITEM.id
      ? WHATS_NEW_ITEM
      : visibleItems.find((i) => i.id === selectedId) ?? visibleItems[0];

  const unreadCount = useMemo(
    () =>
      INBOX_ITEMS.filter((i) => (states[i.id] ?? i.initialState) === 'unread').length,
    [states],
  );

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 2000);
  };

  const selectItem = (id: string) => {
    setSelectedId(id);
    if (id !== WHATS_NEW_ITEM.id && states[id] === 'unread') {
      setStates((prev) => ({ ...prev, [id]: 'read' }));
    }
  };

  const archiveSelected = () => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_ITEM.id) return;
    const idx = visibleItems.findIndex((i) => i.id === selectedItem.id);
    const next = visibleItems[idx + 1] ?? visibleItems[idx - 1];
    setStates((prev) => ({ ...prev, [selectedItem.id]: 'archived' }));
    if (next) setSelectedId(next.id);
    flashNotice(locale === 'zh' ? '已归档（Done）' : 'Archived');
  };

  const snoozeSelected = () => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_ITEM.id) return;
    const idx = visibleItems.findIndex((i) => i.id === selectedItem.id);
    const next = visibleItems[idx + 1] ?? visibleItems[idx - 1];
    setStates((prev) => ({ ...prev, [selectedItem.id]: 'snoozed' }));
    if (next) setSelectedId(next.id);
    flashNotice(locale === 'zh' ? '已稍后提醒（3h）' : 'Snoozed for 3h');
  };

  const toggleReadSelected = () => {
    if (!selectedItem || selectedItem.id === WHATS_NEW_ITEM.id) return;
    setStates((prev) => ({
      ...prev,
      [selectedItem.id]: prev[selectedItem.id] === 'unread' ? 'read' : 'unread',
    }));
  };

  const markAllRead = () => {
    setStates((prev) => {
      const next = { ...prev };
      for (const item of INBOX_ITEMS) {
        if (next[item.id] === 'unread') next[item.id] = 'read';
      }
      return next;
    });
    flashNotice(locale === 'zh' ? '全部标记已读' : 'All marked read');
  };

  const resetInbox = () => {
    setStates(Object.fromEntries(INBOX_ITEMS.map((item) => [item.id, item.initialState])));
    setSelectedChannels(new Set(ALL_CHANNELS));
    setShowArchived(false);
    setSelectedId(INBOX_ITEMS[0]!.id);
    setPromoVisible(true);
    setApprovals({});
    setReplies({});
  };

  /* Close filter popover on outside click */
  useEffect(() => {
    if (!filterOpen) return undefined;
    const onDown = (e: MouseEvent) => {
      if (filterWrapRef.current?.contains(e.target as Node)) return;
      setFilterOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [filterOpen]);

  /* Linear-style keyboard triage flow: J/K, E, H, U, F, R */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') {
          setFilterOpen(false);
          target.blur();
        }
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setFilterOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setFilterOpen(false);
      } else if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
        e.preventDefault();
        const curIdx = visibleItems.findIndex((i) => i.id === selectedId);
        const next = visibleItems[Math.min(visibleItems.length - 1, Math.max(0, curIdx + 1))];
        if (next) selectItem(next.id);
      } else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = visibleItems.findIndex((i) => i.id === selectedId);
        const prev = visibleItems[Math.max(0, curIdx - 1)];
        if (prev) selectItem(prev.id);
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        archiveSelected();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        snoozeSelected();
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        toggleReadSelected();
      } else if (e.key === 'r' || e.key === 'R') {
        if (replyRef.current) {
          e.preventDefault();
          replyRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const filterGroups: CascadeGroup[] = useMemo(
    () => [
      {
        id: 'channel',
        icon: <IconSparkle size={14} />,
        label: locale === 'zh' ? '消息来源 (5)' : 'Source (5)',
        options: ALL_CHANNELS.map((ch) => ({
          id: ch,
          label: CHANNEL_LABEL[locale][ch],
          meta: String(INBOX_ITEMS.filter((i) => i.channel === ch).length),
          selectable: true,
        })),
      },
      {
        id: 'display',
        icon: <IconSettings size={14} />,
        label: locale === 'zh' ? '显示状态' : 'Display',
        options: [
          {
            id: '__show_archived',
            label: locale === 'zh' ? '包含已归档 / 稍后提醒' : 'Show archived & snoozed',
            selectable: true,
          },
        ],
      },
    ],
    [locale],
  );

  const filterSelectedSet = useMemo(() => {
    const next = new Set(selectedChannels);
    if (showArchived) next.add('__show_archived');
    return next;
  }, [selectedChannels, showArchived]);

  const toggleFilterOption = (optionId: string) => {
    if (optionId === '__show_archived') {
      setShowArchived((v) => !v);
      return;
    }
    setSelectedChannels((prev) => {
      const next = new Set(prev);
      if (next.has(optionId)) {
        if (next.size > 1) next.delete(optionId);
      } else {
        next.add(optionId);
      }
      return next;
    });
  };

  const sendReply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyDraft.trim();
    if (!trimmed || !selectedItem) return;
    setReplies((prev) => ({
      ...prev,
      [selectedItem.id]: [...(prev[selectedItem.id] ?? []), trimmed],
    }));
    setReplyDraft('');
    flashNotice(locale === 'zh' ? '回复已记录（原型模拟）' : 'Reply recorded (simulated)');
  };

  const activePayload = selectedItem?.payload[locale];
  const itemReplies = selectedItem ? replies[selectedItem.id] ?? [] : [];
  const activeFilterCount =
    ALL_CHANNELS.length - selectedChannels.size + (showArchived ? 1 : 0);

  return (
    <div className={s.shell} lang={locale}>
      {/* Left Queue Pane */}
      <aside className={s.listPane} aria-label="Inbox queue">
        <header className={s.paneHeader}>
          <div className={s.inboxTitleRow}>
            <h1 className={s.inboxTitle}>Inbox</h1>
            {unreadCount > 0 ? <span className={s.unreadCount}>{unreadCount}</span> : null}
            <button
              type="button"
              className={s.headerIconBtn}
              aria-label="Reset demo items"
              title={locale === 'zh' ? '重置演示数据' : 'Reset fixtures'}
              onClick={resetInbox}
            >
              <IconMore size={15} />
            </button>
          </div>

          <div className={s.headerActions} ref={filterWrapRef}>
            <button
              type="button"
              className={s.headerIconBtn}
              aria-label={locale === 'zh' ? '全部标为已读' : 'Mark all read'}
              title={locale === 'zh' ? '全部标为已读' : 'Mark all read'}
              onClick={markAllRead}
            >
              <IconCheck size={14} />
            </button>

            <button
              type="button"
              className={[s.headerIconBtn, filterOpen || activeFilterCount > 0 ? s.headerIconActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-label={locale === 'zh' ? '筛选 (F)' : 'Filter (F)'}
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((v) => !v)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2 3.5h10M3.8 7h6.4M5.6 10.5h2.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
              </svg>
            </button>

            <button
              type="button"
              className={s.headerIconBtn}
              aria-label={locale === 'zh' ? '显示已归档' : 'Toggle archived'}
              title={locale === 'zh' ? '显示/隐藏已归档' : 'Toggle archived'}
              onClick={() => setShowArchived((v) => !v)}
            >
              <IconSettings size={14} />
            </button>

            <button
              type="button"
              className={s.headerComposeBtn}
              aria-label="New message"
              title={locale === 'zh' ? '重置为全部来源' : 'Show all channels'}
              onClick={() => {
                setSelectedChannels(new Set(ALL_CHANNELS));
                setShowArchived(false);
              }}
            >
              <IconPencil size={13} />
            </button>

            {filterOpen ? (
              <div className={s.filterPopover}>
                <CascadingMenu
                  groups={filterGroups}
                  searchPlaceholder={locale === 'zh' ? '筛选来源或状态…' : 'Filter Inbox...'}
                  shortcutKey="F"
                  selectedIds={filterSelectedSet}
                  onToggleOption={toggleFilterOption}
                  emptyLabel={locale === 'zh' ? '无匹配项' : 'No matches'}
                />
              </div>
            ) : null}
          </div>
        </header>

        {/* Compact channel indicator strip only when filtered */}
        {activeFilterCount > 0 ? (
          <div className={s.activeFilterBar}>
            <span className={s.activeFilterText}>
              {selectedChannels.size < ALL_CHANNELS.length
                ? Array.from(selectedChannels)
                    .map((ch) => CHANNEL_LABEL[locale][ch as InboxChannel])
                    .join(' · ')
                : locale === 'zh'
                  ? '含已归档'
                  : 'Including archived'}
            </span>
            <button
              type="button"
              className={s.activeFilterClear}
              onClick={() => {
                setSelectedChannels(new Set(ALL_CHANNELS));
                setShowArchived(false);
              }}
            >
              {locale === 'zh' ? '清除' : 'Clear'}
            </button>
          </div>
        ) : null}

        <div className={s.listScroll}>
          {visibleItems.length === 0 ? (
            <div className={s.emptyQueue}>
              <p>{locale === 'zh' ? '已全部处理完成' : 'You’re all caught up.'}</p>
              <button type="button" className={s.emptyResetBtn} onClick={resetInbox}>
                {locale === 'zh' ? '恢复演示消息' : 'Restore fixtures'}
              </button>
            </div>
          ) : (
            <ul className={s.queueList} role="listbox" aria-label="Inbox messages">
              {visibleItems.map((item) => {
                const state = states[item.id] ?? item.initialState;
                const isUnread = state === 'unread';
                const isSelected = selectedItem?.id === item.id;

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
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => selectItem(item.id)}
                    >
                      <InboxAvatar item={item} size={28} />
                      <span className={s.rowBody}>
                        <span className={s.rowTop}>
                          <span className={s.rowTitle}>{item.title[locale]}</span>
                          <span className={s.rowTime}>{item.timeAgo}</span>
                        </span>
                        <span className={s.rowPreviewRow}>
                          <span className={s.rowPreview}>{item.preview[locale]}</span>
                          {isUnread ? <span className={s.unreadDot} aria-label="Unread" /> : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Bottom pinned card matching Linear's "What's new in Linear" */}
        {promoVisible ? (
          <div className={s.promoSlot}>
            <div className={s.promoCard}>
              <button
                type="button"
                className={s.promoClose}
                aria-label="Dismiss"
                onClick={() => setPromoVisible(false)}
              >
                <IconClose size={12} />
              </button>
              <button
                type="button"
                className={s.promoTrigger}
                onClick={() => selectItem(WHATS_NEW_ITEM.id)}
              >
                <svg className={s.promoArt} viewBox="0 0 240 86" fill="none" aria-hidden>
                  <line x1="0" y1="43" x2="240" y2="43" stroke="var(--pv-ink)" strokeOpacity="0.06" />
                  <line x1="120" y1="0" x2="120" y2="86" stroke="var(--pv-ink)" strokeOpacity="0.06" />
                  <circle cx="52" cy="43" r="32" stroke="var(--pv-ink)" strokeOpacity="0.14" strokeWidth="1" />
                  <circle cx="120" cy="43" r="32" stroke="var(--pv-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
                  <line x1="96" y1="30" x2="133" y2="67" stroke="var(--pv-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
                  <line x1="103" y1="22" x2="141" y2="60" stroke="var(--pv-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
                  <line x1="112" y1="16" x2="147" y2="51" stroke="var(--pv-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
                  <ellipse cx="176" cy="43" rx="18" ry="32" stroke="var(--pv-ink)" strokeOpacity="0.2" strokeWidth="1" />
                  <ellipse cx="204" cy="43" rx="18" ry="32" stroke="var(--pv-ink)" strokeOpacity="0.14" strokeWidth="1" />
                </svg>
                <div className={s.promoText}>
                  <span className={s.promoTitle}>What&apos;s new in Thylas</span>
                  <span className={s.promoSub}>
                    {locale === 'zh'
                      ? '统一的思考、委派与审批空间'
                      : 'One place to plan, build, and ship'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Right Reading & Action Stage */}
      <section className={s.detailPane} aria-label="Message detail">
        <header className={s.detailHeader}>
          <div className={s.detailHeaderLeft}>
            {selectedItem ? (
              <span className={s.channelChip}>
                <ChannelFilterIcon ch={selectedItem.channel} />
                <span>{CHANNEL_LABEL[locale][selectedItem.channel]}</span>
              </span>
            ) : null}
            {notice ? <span className={s.noticePill}>{notice}</span> : null}
          </div>

          <div className={s.detailHeaderRight}>
            <div className={s.langToggle} role="radiogroup" aria-label="Language">
              {(['zh', 'en'] as CotLocale[]).map((lg) => (
                <button
                  key={lg}
                  type="button"
                  role="radio"
                  aria-checked={locale === lg}
                  className={[s.langBtn, locale === lg ? s.langBtnActive : ''].filter(Boolean).join(' ')}
                  onClick={() => setLocale(lg)}
                >
                  {lg === 'zh' ? '中文' : 'EN'}
                </button>
              ))}
            </div>

            {selectedItem && selectedItem.id !== WHATS_NEW_ITEM.id ? (
              <>
                <button
                  type="button"
                  className={s.headerIconBtn}
                  title={locale === 'zh' ? '稍后提醒 (H)' : 'Snooze (H)'}
                  aria-label="Snooze"
                  onClick={snoozeSelected}
                >
                  <IconOverview size={15} />
                </button>
                <button
                  type="button"
                  className={s.headerIconBtn}
                  title={locale === 'zh' ? '归档完成 (E)' : 'Done / Archive (E)'}
                  aria-label="Archive"
                  onClick={archiveSelected}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                    <rect x="2.2" y="3" width="11.6" height="10" rx="2" stroke="currentColor" strokeWidth="1.2" />
                    <path d="M5.2 8.2 7.2 10.2 10.8 6.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </>
            ) : null}
          </div>
        </header>

        <div className={s.detailScroll}>
          {selectedItem && activePayload ? (
            <article className={s.readingStage}>
              <div className={s.stageEmblem}>
                <InboxAvatar item={selectedItem} size={44} />
              </div>

              <div className={s.stageHeading}>
                <h2 className={s.stageTitle}>{selectedItem.title[locale]}</h2>
                {selectedItem.sender.subtitle ? (
                  <span className={s.stageSubMeta}>{selectedItem.sender.subtitle}</span>
                ) : null}
              </div>

              {/* Polymorphic Stage 1: Official (Linear high-contrast hero showcase) */}
              {activePayload.kind === 'official' ? (
                <div className={s.officialWrap}>
                  <p className={s.stageLead}>{activePayload.subtitle}</p>

                  <div className={s.heroCard} aria-label="Introduction preview">
                    <div className={s.heroMark}>
                      <svg width="68" height="68" viewBox="0 0 68 68" fill="none" aria-hidden>
                        <circle cx="34" cy="34" r="30" fill="#0B0C0E" />
                        <line x1="12" y1="36" x2="34" y2="58" stroke="#FFFFFF" strokeWidth="3.6" />
                        <line x1="18" y1="28" x2="42" y2="52" stroke="#FFFFFF" strokeWidth="3.6" />
                        <line x1="26" y1="21" x2="49" y2="44" stroke="#FFFFFF" strokeWidth="3.6" />
                      </svg>
                    </div>
                    <div className={s.heroBar}>
                      <span className={s.heroPlay}>▶</span>
                      <span className={s.heroTime}>00:00</span>
                      <span className={s.heroTrack} />
                      <span className={s.heroTime}>{activePayload.heroDuration ?? '03:59'}</span>
                      <span className={s.heroRate}>1×</span>
                    </div>
                  </div>

                  <p className={s.stageBody}>{activePayload.body}</p>

                  <div className={s.resourcesBlock}>
                    <h3 className={s.blockTitle}>{locale === 'zh' ? '相关资源' : 'Resources'}</h3>
                    <ul className={s.resourceList}>
                      {activePayload.resources.map((r) => (
                        <li key={r.label} className={s.resourceRow}>
                          <span>{r.label}</span>
                          <span className={s.resourceMeta}>{r.meta}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {/* Polymorphic Stage 2: Single Coworker */}
              {activePayload.kind === 'coworker' ? (
                <div className={s.polyStack}>
                  <div className={s.metaStrip}>
                    <span>{activePayload.scope}</span>
                    {activePayload.approvalTier ? (
                      <span className={s.warnToken}>{activePayload.approvalTier} Gate</span>
                    ) : null}
                  </div>
                  <p className={s.stageLead}>{activePayload.summary}</p>

                  {activePayload.driftNotice ? (
                    <div className={s.surfaceBox}>
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Anchor</span>
                        <span className={s.kvMono}>
                          {activePayload.driftNotice.source}{' '}
                          <span className={s.warnToken}>
                            {activePayload.driftNotice.fromRev} → {activePayload.driftNotice.toRev}
                          </span>
                        </span>
                      </div>
                      <div className={s.kvRow}>
                        <span className={s.kvKey}>Status</span>
                        <span className={s.warnToken}>
                          {locale === 'zh' ? '已主动弃权 · 等待重读' : 'Abstained · awaiting reread'}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {activePayload.diffLines ? (
                    <div className={s.surfaceBox}>
                      <div className={s.boxHead}>
                        <span className={s.kvMono}>{activePayload.diffTarget}</span>
                        {approvals[selectedItem.id] ? (
                          <span
                            className={
                              approvals[selectedItem.id] === 'approved' ? s.okToken : s.errToken
                            }
                          >
                            {approvals[selectedItem.id] === 'approved'
                              ? locale === 'zh'
                                ? '已模拟批准'
                                : 'Approved (sim)'
                              : locale === 'zh'
                                ? '已模拟拒绝'
                                : 'Rejected (sim)'}
                          </span>
                        ) : null}
                      </div>
                      <pre className={s.diffPre}>
                        {activePayload.diffLines.map((line, idx) => (
                          <span
                            key={idx}
                            className={
                              line.type === 'add'
                                ? s.diffAdd
                                : line.type === 'del'
                                  ? s.diffDel
                                  : s.diffCtx
                            }
                          >
                            {line.type === 'add' ? '+ ' : line.type === 'del' ? '- ' : '  '}
                            {line.text}
                          </span>
                        ))}
                      </pre>
                      {activePayload.canApprove && !approvals[selectedItem.id] ? (
                        <div className={s.boxActions}>
                          <button
                            type="button"
                            className={s.btnSolid}
                            onClick={() => {
                              setApprovals((p) => ({ ...p, [selectedItem.id]: 'approved' }));
                              flashNotice(locale === 'zh' ? '已批准提案' : 'Proposal approved');
                            }}
                          >
                            {locale === 'zh' ? '批准并提交 MemTX' : 'Approve & commit'}
                          </button>
                          <button
                            type="button"
                            className={s.btnQuiet}
                            onClick={() => {
                              setApprovals((p) => ({ ...p, [selectedItem.id]: 'rejected' }));
                              flashNotice(locale === 'zh' ? '已退回提案' : 'Proposal rejected');
                            }}
                          >
                            {locale === 'zh' ? '拒绝' : 'Reject'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Polymorphic Stage 3: Multiple Coworkers / Crew */}
              {activePayload.kind === 'coworkers' ? (
                <div className={s.polyStack}>
                  <div className={s.metaStrip}>
                    <span>{activePayload.topology}</span>
                    <span className={s.errToken}>{activePayload.primitive}</span>
                  </div>
                  <p className={s.stageLead}>{activePayload.summary}</p>
                  {activePayload.disputeNote ? (
                    <div className={s.surfaceBox}>
                      <span className={s.kvKey}>{locale === 'zh' ? '分歧焦点' : 'Dispute focus'}</span>
                      <p className={s.stageBody}>{activePayload.disputeNote}</p>
                      <div className={s.boxActions}>
                        <button
                          type="button"
                          className={s.btnSolid}
                          onClick={() => flashNotice(locale === 'zh' ? '已进入 Crew 裁决视图（模拟）' : 'Opened dispute ruling (sim)')}
                        >
                          {locale === 'zh' ? '裁决并继续' : 'Resolve dispute'}
                        </button>
                        <button
                          type="button"
                          className={s.btnQuiet}
                          onClick={() => flashNotice(locale === 'zh' ? '已请求补交负对照样本' : 'Requested negative control')}
                        >
                          {locale === 'zh' ? '要求补证' : 'Request witness'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  <div className={s.surfaceBox}>
                    <span className={s.kvKey}>
                      {locale === 'zh' ? '关键协作轨迹' : 'Recent crew trace'}
                    </span>
                    <CoworkerCotTimeline items={activePayload.cot} density="compact" locale={locale} />
                  </div>
                </div>
              ) : null}

              {/* Polymorphic Stage 4: Human */}
              {activePayload.kind === 'human' ? (
                <div className={s.polyStack}>
                  <div className={s.metaStrip}>
                    <span>{activePayload.mentionContext}</span>
                  </div>
                  <blockquote className={s.quoteBox}>{activePayload.body}</blockquote>
                </div>
              ) : null}

              {/* Polymorphic Stage 5: External third-party connector */}
              {activePayload.kind === 'external' ? (
                <div className={s.polyStack}>
                  <div className={s.metaStrip}>
                    <span>health()</span>
                    <span
                      className={activePayload.health === 'active' ? s.okToken : s.warnToken}
                    >
                      {activePayload.health}
                      {activePayload.reasonCode ? ` · ${activePayload.reasonCode}` : ''}
                    </span>
                  </div>
                  <p className={s.stageLead}>{activePayload.summary}</p>
                  <div className={s.surfaceBox}>
                    {activePayload.fields.map((f) => (
                      <div key={f.key} className={s.kvRow}>
                        <span className={s.kvKey}>{f.key}</span>
                        <span className={s.kvMono}>{f.value}</span>
                      </div>
                    ))}
                    <div className={s.boxActions}>
                      <button
                        type="button"
                        className={s.btnSolid}
                        onClick={() => flashNotice(`${activePayload.ctaLabel} (simulated)`)}
                      >
                        {activePayload.ctaLabel}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Simulated quick replies */}
              {itemReplies.length > 0 ? (
                <div className={s.replyThread}>
                  {itemReplies.map((text, idx) => (
                    <div key={idx} className={s.replyBubble}>
                      <span className={s.replyAuthor}>You</span>
                      <p>{text}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Inline quick reply composer for Coworker & Human */}
              {activePayload.kind === 'coworker' || activePayload.kind === 'human' ? (
                <form className={s.replyComposer} onSubmit={sendReply}>
                  <input
                    ref={replyRef}
                    type="text"
                    className={s.replyInput}
                    placeholder={
                      locale === 'zh'
                        ? `回复 ${selectedItem.sender.name}… (R 聚焦)`
                        : `Reply to ${selectedItem.sender.name}... (press R)`
                    }
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                  />
                  <button type="submit" className={s.replySend} aria-label="Send reply">
                    <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }}>
                      <IconArrow size={13} />
                    </span>
                  </button>
                </form>
              ) : null}

              <footer className={s.kbdHints}>
                <span>
                  <CraftKbd>J</CraftKbd> <CraftKbd>K</CraftKbd> {locale === 'zh' ? '切换' : 'nav'}
                </span>
                <span>
                  <CraftKbd>E</CraftKbd> {locale === 'zh' ? '归档' : 'done'}
                </span>
                <span>
                  <CraftKbd>H</CraftKbd> {locale === 'zh' ? '稍后' : 'snooze'}
                </span>
                <span>
                  <CraftKbd>F</CraftKbd> {locale === 'zh' ? '筛选' : 'filter'}
                </span>
                <span className={s.kbdSpacer}>Prototype fixture</span>
              </footer>
            </article>
          ) : (
            <div className={s.emptyStage}>
              <p>{locale === 'zh' ? '已全部处理完成，无待办消息。' : 'You’re all caught up.'}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
