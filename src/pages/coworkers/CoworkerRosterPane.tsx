import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { getWorkspace } from '../../data/selectors';
import { routes } from '../../lib/routes';
import type { Block, Conversation } from '../../lib/chat';
import { conversationLastAt, conversationsForCoworker } from '../../state/chat';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { IconClose, IconMore, IconPlus, IconSearch } from '../../components/icons';
import s from './coworkerList.module.css';

export type RosterStatusFilter = 'all' | 'active' | 'paused' | 'archived';

function relativeTime(at: number): string {
  const diffMin = Math.round((Date.now() - at) / 60_000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.round(diffHr / 24)}d`;
}

function previewOfConversation(conv: Conversation): {
  text: string;
  tone: 'default' | 'live' | 'warn';
  at: number;
} | null {
  const last = conv.messages.at(-1);
  if (!last) return null;

  const streaming =
    last.role === 'assistant' && last.blocks.some((b) => b.kind === 'text' && b.streaming);
  if (streaming) {
    return { text: 'Thinking…', tone: 'live', at: last.at };
  }

  for (let i = conv.messages.length - 1; i >= 0; i--) {
    const msg = conv.messages[i]!;
    for (const block of msg.blocks) {
      if (
        (block.kind === 'approval' && block.state === 'pending') ||
        ((block.kind === 'proposal' || block.kind === 'diff') && block.status === 'proposed')
      ) {
        return { text: `Needs you · ${block.title}`, tone: 'warn', at: msg.at };
      }
    }
  }

  const text = last.blocks
    .filter((b): b is Extract<Block, { kind: 'text' }> => b.kind === 'text')
    .map((b) => b.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text) {
    return { text: last.role === 'user' ? `You: ${text}` : text, tone: 'default', at: last.at };
  }
  return null;
}

function previewForCoworker(
  cw: Coworker,
  conversations: readonly Conversation[],
): {
  text: string;
  tone: 'default' | 'live' | 'warn';
  timeLabel: string;
  hasGate: boolean;
  isLive: boolean;
} {
  const threads = conversationsForCoworker(conversations, cw);
  for (const thread of threads) {
    const preview = previewOfConversation(thread);
    if (preview) {
      return {
        text: preview.text,
        tone: preview.tone,
        timeLabel: relativeTime(preview.at),
        hasGate: preview.tone === 'warn',
        isLive: preview.tone === 'live',
      };
    }
  }

  const firstWs = cw.memberships[0] ? getWorkspace(cw.memberships[0].wsId)?.name : null;
  const fallback = cw.description || cw.responsibilities.forWork || (firstWs ? `Ready in ${firstWs}` : 'Ready to collaborate');
  return {
    text: fallback,
    tone: 'default',
    timeLabel: cw.status === 'paused' ? 'paused' : cw.status === 'archived' ? 'archived' : threads[0] ? relativeTime(conversationLastAt(threads[0])) : '',
    hasGate: false,
    isLive: false,
  };
}

export function CoworkerRosterPane({
  coworkers,
  allCoworkers,
  pinnedIds,
  selectedId,
  conversations,
  filter,
  query,
  searchOpen,
  onSelect,
  onFilterChange,
  onQueryChange,
  onSearchOpenChange,
  onTogglePin,
  onNewThread,
  onToggleStatus,
  onOpenConfig,
  onOpenFullStudio,
  onSwitchMode,
  onSwitchPerspective,
}: {
  coworkers: readonly Coworker[];
  allCoworkers: readonly Coworker[];
  pinnedIds: readonly string[];
  selectedId: string | null;
  conversations: readonly Conversation[];
  filter: RosterStatusFilter;
  query: string;
  searchOpen: boolean;
  onSelect: (id: string) => void;
  onFilterChange: (next: RosterStatusFilter) => void;
  onQueryChange: (q: string) => void;
  onSearchOpenChange: (open: boolean) => void;
  onTogglePin: (id: string) => void;
  onNewThread: (id: string) => void;
  onToggleStatus: (cw: Coworker) => void;
  onOpenConfig: (id: string) => void;
  onOpenFullStudio: (id: string) => void;
  onSwitchMode: (mode: 'list' | 'grid') => void;
  onSwitchPerspective: (p: 'coworkers' | 'teams') => void;
}) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ cwId: string; top: number; left: number } | null>(null);

  useEffect(() => {
    if (searchOpen) {
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const searching = query.trim().length > 0;
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const pinnedCoworkers = useMemo(() => {
    if (searching) return [];
    const byId = new Map(coworkers.map((c) => [c.id, c]));
    return pinnedIds.map((id) => byId.get(id)).filter((c): c is Coworker => Boolean(c));
  }, [coworkers, pinnedIds, searching]);

  const listCoworkers = useMemo(() => {
    if (searching) return coworkers;
    return coworkers.filter((c) => !pinnedSet.has(c.id));
  }, [coworkers, pinnedSet, searching]);

  const openMenu = (cwId: string, anchor: HTMLButtonElement) => {
    if (menu?.cwId === cwId) {
      setMenu(null);
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const menuW = 186;
    const menuH = 196;
    setMenu({
      cwId,
      left: Math.min(rect.right - menuW, window.innerWidth - menuW - 12),
      top: Math.min(rect.bottom + 4, window.innerHeight - menuH - 12),
    });
  };

  const menuCoworker = menu ? allCoworkers.find((c) => c.id === menu.cwId) ?? null : null;

  return (
    <aside className={s.rosterPane} aria-label="Coworkers roster" data-coworker-roster>
      <header className={s.rosterHead}>
        <div className={s.rosterHeadLeft}>
          <button
            type="button"
            className={[s.perspectiveHeading, s.perspectiveHeadingOn].join(' ')}
            data-perspective="coworkers"
            aria-pressed="true"
            onClick={() => onSwitchPerspective('coworkers')}
          >
            <h1 className={s.rosterTitle}>Coworkers</h1>
          </button>
          <button
            type="button"
            className={s.perspectiveTab}
            data-perspective="teams"
            aria-pressed="false"
            onClick={() => onSwitchPerspective('teams')}
          >
            Teams
          </button>
        </div>

        <div className={s.rosterHeadRight}>
          <div className={s.modePill} role="group" aria-label="View mode">
            <button
              type="button"
              className={[s.modeIconBtn, s.modeIconBtnOn].join(' ')}
              aria-label="List view"
              aria-pressed="true"
              title="List view"
              onClick={() => onSwitchMode('list')}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
              </svg>
            </button>
            <button
              type="button"
              className={s.modeIconBtn}
              aria-label="Grid view"
              aria-pressed="false"
              title="Grid view"
              onClick={() => onSwitchMode('grid')}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                <rect x="2.5" y="2.5" width="4.6" height="4.6" />
                <rect x="8.9" y="2.5" width="4.6" height="4.6" />
                <rect x="2.5" y="8.9" width="4.6" height="4.6" />
                <rect x="8.9" y="8.9" width="4.6" height="4.6" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            className={[s.circleBtn, searchOpen || searching ? s.circleBtnOn : ''].join(' ').trim()}
            aria-label="Toggle coworker search"
            aria-expanded={searchOpen || searching}
            title="Search coworkers (⌘F)"
            onClick={() => {
              if (searchOpen && !searching) {
                onSearchOpenChange(false);
              } else if (searching) {
                onQueryChange('');
                onSearchOpenChange(false);
              } else {
                onSearchOpenChange(true);
              }
            }}
          >
            <IconSearch size={14} />
          </button>

          <Link
            to={routes.coworkerNew()}
            className={s.circleBtn}
            aria-label="Create Coworker"
            title="Create Coworker"
            data-create-coworker
          >
            <IconPlus size={14} />
          </Link>
        </div>
      </header>

      {searchOpen || searching ? (
        <div className={s.searchWrap}>
          <div className={s.searchField}>
            <IconSearch size={13} />
            <input
              ref={searchInputRef}
              type="search"
              className={s.searchInput}
              aria-label="Search coworkers"
              placeholder="Search name, brief…"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  onQueryChange('');
                  onSearchOpenChange(false);
                }
              }}
            />
            {query ? (
              <button
                type="button"
                className={s.searchClear}
                aria-label="Clear search"
                onClick={() => onQueryChange('')}
              >
                <IconClose size={11} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={s.rosterScroll}>
        {coworkers.length === 0 ? (
          <div className={s.rosterEmpty}>
            <span>
              {searching
                ? 'No coworker matches this search.'
                : filter === 'archived'
                  ? 'No archived coworkers.'
                  : filter === 'paused'
                    ? 'No paused coworkers.'
                    : 'No coworkers yet.'}
            </span>
            {searching ? (
              <button
                type="button"
                className={s.filterPillOn}
                onClick={() => onQueryChange('')}
              >
                Clear search
              </button>
            ) : (
              <Link to={routes.coworkerNew()} className={s.rosterHintAdd}>
                <IconPlus size={12} /> Create Coworker
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Top 3 Pinned Grid */}
            {pinnedCoworkers.length > 0 ? (
              <div className={s.pinnedGrid} role="list" aria-label="Pinned coworkers" data-pinned-grid>
                {pinnedCoworkers.map((cw) => {
                  const selected = cw.id === selectedId;
                  const meta = previewForCoworker(cw, conversations);
                  const dotTone = meta.isLive || meta.hasGate
                    ? 'live'
                    : cw.status === 'paused'
                      ? 'warn'
                      : cw.status === 'archived'
                        ? 'muted'
                        : null;

                  return (
                    <div key={cw.id} className={s.pinnedSlot} role="listitem">
                      <button
                        type="button"
                        className={[
                          s.pinnedCard,
                          selected ? s.pinnedCardSelected : '',
                          cw.status !== 'active' ? s.pinnedCardPaused : '',
                        ]
                          .join(' ')
                          .trim()}
                        data-coworker-row={cw.id}
                        data-pinned-coworker={cw.id}
                        aria-current={selected ? 'true' : undefined}
                        title={`${cw.name} — ${cw.description || cw.responsibilities.forWork}`}
                        onClick={() => onSelect(cw.id)}
                      >
                        <span className={s.pinnedAvatarBox}>
                          <span className={s.pinnedAvatarClip}>
                            <CoworkerAvatar id={cw.id} size={58} />
                          </span>
                          {dotTone ? <span className={s.statusBadgeDot} data-tone={dotTone} /> : null}
                        </span>
                        <span className={s.pinnedName}>{cw.name}</span>
                      </button>
                      <button
                        type="button"
                        className={s.pinnedUnpinBtn}
                        aria-label={`Unpin ${cw.name}`}
                        title="Unpin"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(cw.id);
                        }}
                      >
                        <IconClose size={9} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {pinnedCoworkers.length > 0 && listCoworkers.length > 0 ? (
              <div className={s.rosterDivider} />
            ) : null}

            {/* Remaining Coworker Stream */}
            {listCoworkers.length > 0 ? (
              <ul className={s.rosterList} aria-label="Coworkers list">
                {listCoworkers.map((cw) => {
                  const selected = cw.id === selectedId;
                  const meta = previewForCoworker(cw, conversations);
                  const dotTone = meta.isLive || meta.hasGate
                    ? 'live'
                    : cw.status === 'paused'
                      ? 'warn'
                      : cw.status === 'archived'
                        ? 'muted'
                        : null;

                  return (
                    <li key={cw.id} className={s.rosterRowWrap}>
                      <button
                        type="button"
                        className={[
                          s.rosterRow,
                          selected ? s.rosterRowSelected : '',
                          cw.status !== 'active' ? s.rosterRowPaused : '',
                        ]
                          .join(' ')
                          .trim()}
                        data-coworker-row={cw.id}
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => onSelect(cw.id)}
                      >
                        <span className={s.rowAvatarBox}>
                          <span className={s.rowAvatarClip}>
                            <CoworkerAvatar id={cw.id} size={38} />
                          </span>
                          {dotTone ? <span className={s.statusBadgeDot} data-tone={dotTone} /> : null}
                        </span>
                        <span className={s.rowBody}>
                          <span className={s.rowTop}>
                            <span className={s.rowName}>{cw.name}</span>
                            {meta.timeLabel ? (
                              <span
                                className={[
                                  s.rowTime,
                                  cw.status === 'paused' ? s.rowTimeWarn : '',
                                ]
                                  .join(' ')
                                  .trim()}
                              >
                                {meta.timeLabel}
                              </span>
                            ) : null}
                          </span>
                          <span
                            className={[
                              s.rowPreview,
                              meta.tone === 'live'
                                ? s.rowPreviewLive
                                : meta.tone === 'warn'
                                  ? s.rowPreviewWarn
                                  : '',
                            ]
                              .join(' ')
                              .trim()}
                          >
                            {meta.text}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className={[s.rowMoreBtn, menu?.cwId === cw.id ? s.rowMoreBtnOpen : '']
                          .join(' ')
                          .trim()}
                        aria-label={`Actions for ${cw.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menu?.cwId === cw.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          openMenu(cw.id, e.currentTarget);
                        }}
                      >
                        <IconMore size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {!searching && coworkers.length <= 3 ? (
              <Link to={routes.coworkerNew()} className={s.rosterHintAdd}>
                <IconPlus size={12} /> Add coworker
              </Link>
            ) : null}
          </>
        )}
      </div>

      {/* Bottom quiet status filter */}
      <footer className={s.rosterFoot}>
        <div className={s.filterGroup} role="group" aria-label="Filter by status">
          {(['all', 'active', 'paused', 'archived'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={[s.filterPill, filter === f ? s.filterPillOn : ''].join(' ').trim()}
              aria-pressed={filter === f}
              onClick={() => onFilterChange(f)}
            >
              {f[0]!.toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <span className={s.rosterCount}>{coworkers.length}</span>
      </footer>

      {/* Fixed context menu so scroll container never clips it */}
      {menu && menuCoworker ? (
        <div
          ref={menuRef}
          className={[s.rowMenu, 'glass'].join(' ')}
          role="menu"
          aria-label={`${menuCoworker.name} actions`}
          style={{ top: menu.top, left: menu.left }}
        >
          <button
            type="button"
            role="menuitem"
            className={s.menuRow}
            onClick={() => {
              onTogglePin(menuCoworker.id);
              setMenu(null);
            }}
          >
            {pinnedSet.has(menuCoworker.id) ? 'Unpin from top' : 'Pin to top (max 3)'}
          </button>
          <button
            type="button"
            role="menuitem"
            className={s.menuRow}
            disabled={menuCoworker.status !== 'active'}
            onClick={() => {
              onNewThread(menuCoworker.id);
              setMenu(null);
            }}
          >
            New thread
          </button>
          <div className={s.menuDivider} />
          <button
            type="button"
            role="menuitem"
            className={s.menuRow}
            onClick={() => {
              onToggleStatus(menuCoworker);
              setMenu(null);
            }}
          >
            {menuCoworker.status === 'active' ? 'Pause coworker' : 'Resume coworker'}
          </button>
          <button
            type="button"
            role="menuitem"
            className={s.menuRow}
            onClick={() => {
              onOpenConfig(menuCoworker.id);
              setMenu(null);
            }}
          >
            Configure…
          </button>
          <button
            type="button"
            role="menuitem"
            className={s.menuRow}
            onClick={() => {
              onOpenFullStudio(menuCoworker.id);
              setMenu(null);
            }}
          >
            Open full studio ↗
          </button>
        </div>
      ) : null}
    </aside>
  );
}
