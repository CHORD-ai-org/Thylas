import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { getFile, processesIn, recent } from '../data/selectors';
import { USER } from '../data/mock';
import {
  MAX_WORKSPACE_NAME,
  WORKSPACE_ACCENTS,
  createWorkspace,
  deleteWorkspace,
  updateWorkspace,
  useWorkspaces,
  workspaceAccentOf,
} from '../state/workspaces';
import { pushToast } from '../state/toast';
import { useChat } from '../state/chat';
import { useCompute } from '../state/compute';
import { coworkersView, useCoworkers } from '../state/coworkers';
import { unreadInboxCount, useInbox } from '../state/inbox';
import { displayNameOf, useUser } from '../state/user';
import type { FileKind, RunState, Workspace, WorkspaceAccent } from '../data/types';
import { useApp } from '../state/app';
import { RecentGlyph, type RecentGlyphKind } from '../components/RecentGlyph';
import { IconButton, Tooltip } from '../components/ui';
import {
  IconAccount,
  IconChat,
  IconCheck,
  IconChevron,
  IconCompute,
  IconConnect,
  IconCoworker,
  IconFiles,
  IconFolder,
  IconFolderPlus,
  IconInbox,
  IconLayers,
  IconMore,
  IconNotes,
  IconOverview,
  IconPencil,
  IconRail,
  IconRecently,
  IconSearch,
  IconSettings,
  IconSkill,
  IconTrash,
} from '../components/icons';
import s from './shell.module.css';

const VISIBLE_WS_LIMIT = 5;

const ACCENT_LABEL: Record<WorkspaceAccent, string> = {
  blue: 'Blue',
  green: 'Green',
  clay: 'Clay',
  violet: 'Violet',
  teal: 'Teal',
  amber: 'Amber',
};

function RailItem({
  label,
  tooltipLabel,
  path,
  icon,
  active,
  trailing,
  dot,
  collapsed,
}: {
  label: string;
  tooltipLabel?: string;
  path: string;
  icon: React.ReactNode;
  active: boolean;
  trailing?: React.ReactNode;
  dot?: boolean;
  collapsed: boolean;
}) {
  const navigate = useNavigate();
  const btn = (
    <button
      type="button"
      className={[s.railItem, active ? s.railActive : ''].join(' ')}
      data-rail-item={path}
      onClick={() => navigate(path)}
      aria-label={collapsed ? (tooltipLabel ?? label) : undefined}
      aria-current={active ? 'page' : undefined}
    >
      <span className={s.railIcon}>
        {icon}
        {collapsed && dot ? <span className={s.railCollapsedDot} aria-hidden /> : null}
      </span>
      {collapsed ? null : <span className={s.railLabel}>{label}</span>}
      {collapsed ? null : trailing}
    </button>
  );
  return collapsed ? (
    <Tooltip label={tooltipLabel ?? label} side="right">
      {btn}
    </Tooltip>
  ) : (
    btn
  );
}

export type RailMoreEntry = {
  id: string;
  label: string;
  description: string;
  path: string;
  icon: React.ReactNode;
  match: (pathname: string) => boolean;
};

type QuickRecentRow = {
  key: string;
  label: string;
  route: string;
  kind: RecentGlyphKind;
  fileKind?: FileKind;
  state?: RunState;
  coworkerId?: string;
  fresh: boolean;
};

function inferRecentFileKind(id: string, label: string): FileKind {
  const found = getFile(id)?.kind;
  if (found) return found;
  const ext = label.split('.').pop()?.toLowerCase();
  if (
    ext === 'pdf' ||
    ext === 'csv' ||
    ext === 'md' ||
    ext === 'parquet' ||
    ext === 'json' ||
    ext === 'png' ||
    ext === 'txt'
  ) {
    return ext;
  }
  return 'txt';
}

function isFreshWhen(when: string): boolean {
  const low = when.toLowerCase();
  return (
    low.includes('now') ||
    low.includes('m ago') ||
    low.includes('h ago') ||
    low === 'today' ||
    low.includes('yesterday') ||
    low === '1d ago'
  );
}

/**
 * Extensible secondary navigation items hosted under Sidebar → More.
 * `Recently` displays a live Notion-style quick-access list directly inside
 * the More popover; append additional entries here as new tools are added.
 */
const MORE_EXTRA_ITEMS: readonly RailMoreEntry[] = [
  {
    id: 'calendar',
    label: 'Calendar',
    description: '日历 · 跨天排期与农历视图',
    path: routes.calendar(),
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="2" y="3" width="12" height="11" rx="2" />
        <path d="M5 1.8v2.4M11 1.8v2.4M2 6.4h12" />
      </svg>
    ),
    match: (pathname) => pathname === routes.calendar() || pathname.startsWith(`${routes.calendar()}/`),
  },
  {
    id: 'quemira',
    label: 'Quemira',
    description: '星空溯源与共享认知空间 (GSC Core)',
    path: routes.quemira(),
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="8" cy="8" r="1.9" />
        <circle cx="3" cy="4.2" r="1.1" />
        <circle cx="13" cy="11.8" r="1.1" />
        <path d="M4 5l2.5 1.8M9.5 9.2L12 11" />
      </svg>
    ),
    match: (pathname) => pathname === routes.quemira() || pathname.startsWith(`${routes.quemira()}/`),
  },
];

function RailMore({
  collapsed,
  pathname,
  onOpenChange,
}: {
  collapsed: boolean;
  pathname: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const chat = useChat();
  useCoworkers();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const isRecentlyRoute = pathname === routes.recently();
  const activeExtra = MORE_EXTRA_ITEMS.find((item) => item.match(pathname)) ?? null;
  const activeLabel = isRecentlyRoute ? 'Recently' : (activeExtra?.label ?? null);

  /* Live recent list (threads + workspace items + coworkers), capped to 8 calm rows. */
  const quickRecent: QuickRecentRow[] = [];
  for (const conv of chat.conversations.filter((c) => !c.archivedAt).slice(0, 2)) {
    quickRecent.push({
      key: `thread-${conv.id}`,
      label: conv.title || 'Untitled thread',
      route: routes.chatConversation(conv.id),
      kind: 'thread',
      fresh: true,
    });
  }
  for (const item of recent().slice(0, 7)) {
    quickRecent.push({
      key: `${item.kind}-${item.id}`,
      label: item.label,
      route: item.route,
      kind: item.kind,
      fileKind: item.kind === 'file' ? inferRecentFileKind(item.id, item.label) : undefined,
      state: item.state,
      fresh: isFreshWhen(item.when),
    });
  }
  for (const cw of coworkersView().slice(0, 2)) {
    if (quickRecent.length >= 8) break;
    quickRecent.push({
      key: `coworker-${cw.id}`,
      label: cw.name,
      route: routes.coworker(cw.id),
      kind: 'coworker',
      coworkerId: cw.id,
      fresh: false,
    });
  }
  const visibleRecent = quickRecent.slice(0, 8);

  const updatePos = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const railRight = el.closest('aside')?.getBoundingClientRect().right ?? rect.right;
    const menuWidth = 264;
    const estHeight = 112 + visibleRecent.length * 34 + MORE_EXTRA_ITEMS.length * 36;
    const left = Math.min(railRight + 8, window.innerWidth - menuWidth - 12);
    const top = Math.min(rect.top - 10, window.innerHeight - estHeight - 12);
    setPos({ top: Math.max(12, top), left: Math.max(12, left) });
  }, [visibleRecent.length]);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const toggle = () => {
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (popRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        btnRef.current?.focus();
      }
    };
    const onViewport = () => updatePos();
    const ro =
      typeof ResizeObserver !== 'undefined' && btnRef.current
        ? new ResizeObserver(() => updatePos())
        : null;
    if (ro && btnRef.current) ro.observe(btnRef.current);

    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onViewport);
    return () => {
      ro?.disconnect();
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onViewport);
    };
  }, [open, updatePos, close]);

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    if (items.length === 0) return;
    const here = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(here + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(here - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const tooltip = activeLabel ? `More · ${activeLabel}` : 'More';

  const trigger = (
    <button
      ref={btnRef}
      type="button"
      className={[s.railItem, activeLabel || open ? s.railActive : ''].join(' ').trim()}
      data-rail-item="/more"
      data-rail-more
      onClick={toggle}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={collapsed ? tooltip : undefined}
      aria-current={activeLabel ? 'page' : undefined}
    >
      <span className={s.railIcon}>
        <IconMore />
      </span>
      {collapsed ? null : <span className={s.railLabel}>More</span>}
      {collapsed ? null : (
        <span className={s.railMoreTrail}>
          {activeLabel ? <span className={s.railMoreCurrent}>{activeLabel}</span> : null}
          <span className={s.railMoreChevron} data-open={open || undefined} aria-hidden>
            <IconChevron size={11} dir="right" />
          </span>
        </span>
      )}
    </button>
  );

  return (
    <>
      {collapsed ? (
        <Tooltip label={tooltip} side="right">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      {open && pos
        ? createPortal(
            <div
              ref={popRef}
              className={[s.railMoreMenu, 'glass'].join(' ')}
              role="menu"
              aria-label="More navigation"
              data-rail-more-menu
              style={{ top: pos.top, left: pos.left }}
              onKeyDown={onMenuKeyDown}
            >
              {/* Top-level peer entries: Recently, Calendar, and future More apps */}
              <div className={s.railMorePeers}>
                <button
                  type="button"
                  role="menuitem"
                  className={[s.railMorePeerRow, isRecentlyRoute ? s.railMorePeerRowActive : '']
                    .join(' ')
                    .trim()}
                  data-rail-more-item="recently"
                  aria-current={isRecentlyRoute ? 'page' : undefined}
                  onClick={() => {
                    close();
                    navigate(routes.recently());
                  }}
                >
                  <span className={s.railMorePeerIcon}>
                    <IconRecently size={15} />
                  </span>
                  <span className={s.railMorePeerLabel}>Recently</span>
                  {isRecentlyRoute ? (
                    <span className={s.railMoreCheck} aria-hidden>
                      <IconCheck size={12} />
                    </span>
                  ) : null}
                </button>

                {MORE_EXTRA_ITEMS.map((item) => {
                  const isCurrent = item.match(pathname);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className={[s.railMorePeerRow, isCurrent ? s.railMorePeerRowActive : '']
                        .join(' ')
                        .trim()}
                      data-rail-more-item={item.id}
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={() => {
                        close();
                        navigate(item.path);
                      }}
                    >
                      <span className={s.railMorePeerIcon}>{item.icon}</span>
                      <span className={s.railMorePeerLabel}>{item.label}</span>
                      {isCurrent ? (
                        <span className={s.railMoreCheck} aria-hidden>
                          <IconCheck size={12} />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className={s.wsMenuDivider} />

              {/* Compact Notion-style quick recent jump list */}
              <div className={s.railRecentHead}>
                <span className={s.railRecentEyebrow}>Recent</span>
                <button
                  type="button"
                  role="menuitem"
                  className={s.railRecentAllBtn}
                  onClick={() => {
                    close();
                    navigate(routes.recently());
                  }}
                >
                  <span>All</span>
                  <IconChevron size={10} dir="right" />
                </button>
              </div>

              <div className={s.railRecentList} data-rail-recent-list>
                {visibleRecent.map((item) => {
                  const isCurrent = pathname === item.route;
                  const dimmed = !item.fresh && !isCurrent;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      className={[
                        s.railRecentRow,
                        isCurrent ? s.railRecentRowActive : '',
                        dimmed ? s.railRecentRowDim : '',
                      ]
                        .join(' ')
                        .trim()}
                      data-rail-recent-row={item.key}
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={() => {
                        close();
                        navigate(item.route);
                      }}
                    >
                      <RecentGlyph
                        kind={item.kind}
                        fileKind={item.fileKind}
                        state={item.state}
                        coworkerId={item.coworkerId}
                        size={18}
                        dimmed={dimmed}
                      />
                      <span className={s.railRecentTitle}>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * The「自定义」entry (design brief): one row at the rail foot that opens a two
 * item menu — 技能 (global) and 素材 (the workspace's materials). A menu, not
 * navigation: these two live in different scopes, so one row cannot be both.
 */
function RailCustom({
  collapsed,
  materialsPath,
  materialsTitle,
  onOpenChange,
}: {
  collapsed: boolean;
  materialsPath: string | null;
  materialsTitle: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((v) => !v);
  };
  const close = () => {
    setOpen(false);
  };
  return (
    <div ref={wrapRef} className={s.railCustom} data-rail-custom>
      <button
        type="button"
        className={[s.railItem, open ? s.railActive : ''].join(' ')}
        data-rail-item="/custom"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Customize"
        title={collapsed ? 'Customize' : undefined}
      >
        <span className={s.railIcon}>
          <IconSkill />
        </span>
        {collapsed ? null : <span className={s.railLabel}>Customize</span>}
      </button>
      {open ? (
        <div className={[s.railPop, 'glass'].join(' ')} role="menu" aria-label="Customize" data-custom-pop>
          <button
            type="button"
            role="menuitem"
            className={s.railPopRow}
            data-custom-skills
            onClick={() => {
              close();
              navigate(routes.skills());
            }}
          >
            <IconSkill size={13} />
            Skills
          </button>
          <button
            type="button"
            role="menuitem"
            className={s.railPopRow}
            data-custom-materials
            disabled={materialsPath === null}
            title={materialsPath === null ? materialsTitle : undefined}
            onClick={() => {
              if (!materialsPath) return;
              close();
              navigate(materialsPath);
            }}
          >
            <IconFiles size={13} />
            Materials
          </button>
        </div>
      ) : null}
    </div>
  );
}

function needsYou(ws: Workspace): number {
  return processesIn(ws.id).filter((p) => p.state === 'needs_input').length;
}

type MenuAnchor = {
  wsId: string;
  top: number;
  left: number;
};

export function Rail() {
  const {
    railCollapsed,
    railAutoCollapse,
    railPeeking,
    toggleRail,
    toggleRailAutoCollapse,
    setRailPeeking,
    openPalette,
  } = useApp();
  const workspaces = useWorkspaces();
  /* Subscribed so the rail follows a machine being added or removed. */
  useCompute();
  const inboxState = useInbox();
  const inboxUnread = unreadInboxCount(inboxState);
  const user = useUser();
  const { pathname } = useLocation();
  /* Materials are per workspace: the「素材」row lands in the current one. */
  const materialsWs = workspaces.find((w) => pathname.startsWith(`/w/${w.id}`)) ?? workspaces[0];
  const materialsPath = materialsWs ? routes.files(materialsWs.id) : null;
  const navigate = useNavigate();

  // ChatGPT-style Projects sidebar state for Workspaces
  const [wsSectionOpen, setWsSectionOpen] = useState(true);
  const [showAllWs, setShowAllWs] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);

  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [userMenuPos, setUserMenuPos] = useState<{ bottom: number; left: number } | null>(null);
  const [customMenuOpen, setCustomMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const createInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const hoveredRef = useRef(false);
  const enterTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);

  const railBusy =
    creating ||
    renamingId !== null ||
    menuAnchor !== null ||
    userMenuPos !== null ||
    customMenuOpen ||
    moreMenuOpen;

  /* Visually expanded while hovering/peeking even though layout stays collapsed. */
  const visualCollapsed = railCollapsed && !railPeeking;

  const clearPeekTimers = () => {
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  useEffect(() => () => clearPeekTimers(), []);

  /* If a menu or inline input closes while cursor already left, glide shut. */
  useEffect(() => {
    if (!railCollapsed || !railPeeking || railBusy || hoveredRef.current) return undefined;
    const t = window.setTimeout(() => setRailPeeking(false), 220);
    return () => window.clearTimeout(t);
  }, [railCollapsed, railPeeking, railBusy, setRailPeeking]);

  const onRailMouseEnter = () => {
    hoveredRef.current = true;
    if (!railCollapsed) return;
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (railPeeking) return;
    enterTimerRef.current = window.setTimeout(() => {
      enterTimerRef.current = null;
      setRailPeeking(true);
    }, 105);
  };

  const onRailMouseLeave = () => {
    hoveredRef.current = false;
    if (!railCollapsed) return;
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (railBusy) return;
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      setRailPeeking(false);
    }, 240);
  };

  const onRailFocus = () => {
    if (railCollapsed) setRailPeeking(true);
  };

  const onRailBlur = (e: React.FocusEvent<HTMLElement>) => {
    if (!railCollapsed || railBusy || hoveredRef.current) return;
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && railRef.current?.contains(nextTarget)) return;
    setRailPeeking(false);
  };

  const handleAutoCollapseToggle = () => {
    clearPeekTimers();
    if (railAutoCollapse) {
      toggleRailAutoCollapse();
      pushToast({ message: 'Sidebar pinned open', tone: 'plain' });
    } else if (railCollapsed) {
      /* Manually collapsed and peeking -> pin open */
      toggleRail();
      pushToast({ message: 'Sidebar pinned open', tone: 'plain' });
    } else {
      /* Pinned open -> turn on auto-collapse; keep peeking until mouse leaves */
      toggleRailAutoCollapse();
      if (hoveredRef.current) setRailPeeking(true);
      pushToast({
        message: 'Sidebar auto-collapse enabled',
        detail: 'Hover the left edge to peek',
        tone: 'plain',
      });
    }
  };

  const menuWs = menuAnchor ? workspaces.find((w) => w.id === menuAnchor.wsId) ?? null : null;

  useEffect(() => {
    if (creating) createInputRef.current?.focus();
  }, [creating]);

  useEffect(() => {
    if (renamingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingId]);

  useEffect(() => {
    if (!menuAnchor) return;
    const onPointer = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuRef.current?.contains(target)) return;
      if (target?.closest('[data-ws-menu-btn]')) return;
      setMenuAnchor(null);
      setConfirmDeleteId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuAnchor(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuAnchor]);

  useEffect(() => {
    if (!userMenuPos) return;
    const onPointer = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (userMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-rail-user]')) return;
      setUserMenuPos(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuPos(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [userMenuPos]);

  /* Standard desktop shortcuts: Ctrl+, opens Settings; G then I jumps to Inbox. */
  useEffect(() => {
    let gPressedAt = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setUserMenuPos(null);
        navigate(routes.settings());
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const now = Date.now();
      if (key === 'g') {
        gPressedAt = now;
        return;
      }
      if (key === 'i' && now - gPressedAt < 800) {
        gPressedAt = 0;
        e.preventDefault();
        navigate(routes.inbox());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  const submitNewWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createWorkspace(newName);
    if (!res.ok) {
      setCreateErr(res.message);
      return;
    }
    setNewName('');
    setCreateErr(null);
    setCreating(false);
    pushToast({ message: `Created workspace “${res.workspace.name}”`, tone: 'ok' });
    navigate(routes.workspace(res.workspace.id));
  };

  const commitRename = (ws: Workspace) => {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === ws.name) {
      setRenamingId(null);
      return;
    }
    const res = updateWorkspace(ws.id, { name: trimmed });
    if (!res.ok) {
      pushToast({ message: res.message, tone: 'error' });
      return;
    }
    setRenamingId(null);
    pushToast({ message: `Renamed to “${res.workspace.name}”`, tone: 'ok' });
  };

  const openWsMenu = (wsId: string, buttonEl: HTMLButtonElement) => {
    if (menuAnchor?.wsId === wsId) {
      setMenuAnchor(null);
      setConfirmDeleteId(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuWidth = 200;
    const menuHeight = 205;
    const left = Math.min(rect.right + 6, window.innerWidth - menuWidth - 12);
    const top = Math.min(rect.top - 4, window.innerHeight - menuHeight - 12);
    setConfirmDeleteId(null);
    setMenuAnchor({ wsId, top: Math.max(12, top), left: Math.max(12, left) });
  };

  const handleDeleteWorkspace = (ws: Workspace) => {
    if (confirmDeleteId !== ws.id) {
      setConfirmDeleteId(ws.id);
      return;
    }
    const viewingThis = pathname.startsWith(`/w/${ws.id}`);
    const summary = deleteWorkspace(ws.id);
    setMenuAnchor(null);
    setConfirmDeleteId(null);
    if (summary) {
      pushToast({ message: `Deleted workspace “${summary.name}”`, tone: 'plain' });
      if (viewingThis) navigate(routes.overview());
    }
  };

  const visibleWorkspaces = showAllWs ? workspaces : workspaces.slice(0, VISIBLE_WS_LIMIT);
  const hiddenCount = Math.max(0, workspaces.length - VISIBLE_WS_LIMIT);

  /* One arrow-key model for the whole rail: ↓↑ between siblings, Home/End jump. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && railCollapsed && railPeeking && !railBusy) {
      setRailPeeking(false);
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    if (active?.tagName === 'INPUT') return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-rail-item]'));
    const here = items.indexOf(active as HTMLElement);
    if (here === -1) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, here + 1) : Math.max(0, here - 1);
      items[next]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      (e.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
    }
  };

  return (
    <div className={s.railTrack}>
      <aside
        ref={railRef}
        className={s.rail}
        data-collapsed={visualCollapsed || undefined}
        data-peeking={railPeeking || undefined}
        data-auto-collapse={railAutoCollapse || undefined}
        onKeyDown={onKeyDown}
        onMouseEnter={onRailMouseEnter}
        onMouseLeave={onRailMouseLeave}
        onFocus={onRailFocus}
        onBlur={onRailBlur}
      >
        <div className={s.brand}>
          <button
            type="button"
            className={s.brandToggle}
            onClick={toggleRail}
            aria-label="Toggle sidebar"
            data-rail-brand
            title={railCollapsed ? 'Pin sidebar open (Ctrl B)' : 'Collapse sidebar (Ctrl B)'}
          >
            <span className={s.brandMark} aria-hidden>
              τ
            </span>
            {visualCollapsed ? null : <span className={s.brandName}>Thylas</span>}
          </button>
          {visualCollapsed ? null : (
            <span className={s.brandActions}>
              <IconButton label="Search or jump to (Ctrl K)" onClick={openPalette}>
                <IconSearch />
              </IconButton>
              <IconButton
                label={
                  railAutoCollapse || railCollapsed
                    ? 'Pin sidebar open (Ctrl B)'
                    : 'Auto-collapse sidebar'
                }
                active={railAutoCollapse}
                onClick={handleAutoCollapseToggle}
                data-rail-auto-toggle
              >
                <IconRail size={15} />
              </IconButton>
            </span>
          )}
        </div>

        <nav className={s.railNav} aria-label="Global">
          <RailItem
            label="Overview"
            path={routes.overview()}
            icon={<IconOverview />}
            active={pathname === routes.overview() || pathname === '/'}
            collapsed={visualCollapsed}
          />
          <RailItem
            label="Inbox"
            tooltipLabel={inboxUnread > 0 ? `Inbox · ${inboxUnread} unread` : 'Inbox'}
            path={routes.inbox()}
            icon={<IconInbox />}
            active={pathname.startsWith('/inbox')}
            dot={inboxUnread > 0}
            trailing={
              inboxUnread > 0 ? (
                <span className={s.railBadge} data-inbox-unread>
                  {inboxUnread}
                </span>
              ) : undefined
            }
            collapsed={visualCollapsed}
          />
          <RailItem
            label="Compute"
            path={routes.compute()}
            icon={<IconCompute />}
            active={pathname.startsWith('/compute')}
            collapsed={visualCollapsed}
          />
          <RailItem
            label="Connect"
            path={routes.connect()}
            icon={<IconConnect />}
            active={pathname.startsWith('/connect')}
            collapsed={visualCollapsed}
          />
          <RailMore
            collapsed={visualCollapsed}
            pathname={pathname}
            onOpenChange={setMoreMenuOpen}
          />
        </nav>

        {/* ChatGPT Projects-style Workspaces section */}
        <div className={s.railSection} data-ws-section>
          {visualCollapsed ? (
          <>
            <div className={s.railRule} />
            <div className={s.wsCollapsedList}>
              <Tooltip label="New workspace" side="right">
                <button
                  type="button"
                  className={s.railItem}
                  data-rail-item="ws:new"
                  aria-label="New workspace"
                  onClick={() => {
                    if (railAutoCollapse) setRailPeeking(true);
                    else toggleRail();
                    setWsSectionOpen(true);
                    setCreating(true);
                  }}
                >
                  <span className={s.railIcon}>
                    <IconFolderPlus size={15} />
                  </span>
                </button>
              </Tooltip>
              {visibleWorkspaces.map((ws) => {
                const active = pathname.startsWith(`/w/${ws.id}`);
                const accent = workspaceAccentOf(ws);
                return (
                  <Tooltip key={ws.id} label={ws.name} side="right">
                    <button
                      type="button"
                      className={[s.railItem, active ? s.railActive : ''].join(' ').trim()}
                      data-rail-item={routes.workspace(ws.id)}
                      data-ws-row={ws.id}
                      aria-label={ws.name}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => navigate(routes.workspace(ws.id))}
                    >
                      <span
                        className={s.wsFolderIcon}
                        style={{ '--ws-hue': `var(--cover-${accent})` } as React.CSSProperties}
                      >
                        <IconFolder size={15} />
                      </span>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className={s.wsSectionHead}
              aria-expanded={wsSectionOpen}
              onClick={() => setWsSectionOpen((v) => !v)}
              data-ws-section-toggle
            >
              <span>Workspaces</span>
              <span className={s.wsSectionChevron} data-open={wsSectionOpen || undefined}>
                <IconChevron size={11} dir="right" />
              </span>
            </button>

            {wsSectionOpen ? (
              <div className={s.wsList}>
                {creating ? (
                  <form className={s.wsCreateInline} onSubmit={submitNewWorkspace}>
                    <div className={s.wsCreateInputRow}>
                      <span className={s.wsFolderIcon} style={{ '--ws-hue': 'var(--ink-3)' } as React.CSSProperties}>
                        <IconFolderPlus size={15} />
                      </span>
                      <input
                        ref={createInputRef}
                        className={s.wsInlineInput}
                        value={newName}
                        maxLength={MAX_WORKSPACE_NAME}
                        placeholder="Workspace name…"
                        aria-label="New workspace name"
                        data-ws-create-input
                        onChange={(e) => {
                          setNewName(e.target.value);
                          if (createErr) setCreateErr(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setCreating(false);
                            setNewName('');
                            setCreateErr(null);
                          }
                        }}
                        onBlur={() => {
                          if (!newName.trim()) {
                            setCreating(false);
                            setCreateErr(null);
                          }
                        }}
                      />
                    </div>
                    {createErr ? <span className={s.wsInlineErr}>{createErr}</span> : null}
                  </form>
                ) : (
                  <button
                    type="button"
                    className={s.wsNewRow}
                    data-rail-item="ws:new"
                    data-ws-create-inline
                    onClick={() => {
                      setCreateErr(null);
                      setCreating(true);
                    }}
                  >
                    <span className={s.railIcon}>
                      <IconFolderPlus size={15} />
                    </span>
                    <span className={s.railLabel}>New workspace</span>
                  </button>
                )}

                {visibleWorkspaces.map((ws) => {
                  const active = pathname.startsWith(`/w/${ws.id}`);
                  const accent = workspaceAccentOf(ws);
                  const pending = needsYou(ws);
                  const menuOpen = menuAnchor?.wsId === ws.id;
                  const isRenaming = renamingId === ws.id;

                  return (
                    <div
                      key={ws.id}
                      className={[
                        s.wsItemWrap,
                        active ? s.wsItemWrapActive : '',
                        menuOpen ? s.wsItemWrapMenuOpen : '',
                      ]
                        .join(' ')
                        .trim()}
                    >
                      {isRenaming ? (
                        <form
                          className={s.wsRenameForm}
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(ws);
                          }}
                        >
                          <span
                            className={s.wsFolderIcon}
                            style={{ '--ws-hue': `var(--cover-${accent})` } as React.CSSProperties}
                          >
                            <IconFolder size={15} />
                          </span>
                          <input
                            ref={renameInputRef}
                            className={s.wsRenameInput}
                            value={renameValue}
                            maxLength={MAX_WORKSPACE_NAME}
                            aria-label={`Rename ${ws.name}`}
                            data-ws-rename-input
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => commitRename(ws)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setRenamingId(null);
                              }
                            }}
                          />
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={s.wsItemMain}
                            data-rail-item={routes.workspace(ws.id)}
                            data-ws-row={ws.id}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => navigate(routes.workspace(ws.id))}
                            title={ws.description ? `${ws.name} — ${ws.description}` : ws.name}
                          >
                            <span
                              className={s.wsFolderIcon}
                              style={{ '--ws-hue': `var(--cover-${accent})` } as React.CSSProperties}
                            >
                              <IconFolder size={15} />
                            </span>
                            <span className={s.wsItemLabel}>{ws.name}</span>
                          </button>

                          {pending > 0 ? (
                            <span className={s.wsPendingDot} title={`${pending} need you`} />
                          ) : null}

                          <button
                            type="button"
                            className={s.wsMoreBtn}
                            aria-label={`Options for ${ws.name}`}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            data-ws-menu-btn={ws.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              openWsMenu(ws.id, e.currentTarget);
                            }}
                          >
                            <IconMore size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}

                {hiddenCount > 0 ? (
                  <button
                    type="button"
                    className={s.wsSeeMore}
                    onClick={() => setShowAllWs((v) => !v)}
                    data-ws-see-more
                  >
                    <span className={s.railIcon}>
                      <IconMore size={14} />
                    </span>
                    <span className={s.railLabel}>
                      {showAllWs ? 'Show less' : `See more (${hiddenCount})`}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Floating fixed context menu so .rail overflow never clips it */}
      {menuAnchor && menuWs ? (
        <div
          ref={menuRef}
          className={[s.wsContextMenu, 'glass'].join(' ')}
          role="menu"
          aria-label={`${menuWs.name} options`}
          data-ws-menu={menuWs.id}
          style={{ top: menuAnchor.top, left: menuAnchor.left }}
        >
          <div className={s.wsMenuSectionLabel}>Folder color</div>
          <div className={s.wsSwatchRow} role="group" aria-label="Workspace color">
            {WORKSPACE_ACCENTS.map((accent) => {
              const selected = workspaceAccentOf(menuWs) === accent;
              return (
                <button
                  key={accent}
                  type="button"
                  className={[s.wsSwatch, selected ? s.wsSwatchOn : ''].join(' ').trim()}
                  style={{ '--swatch': `var(--cover-${accent})` } as React.CSSProperties}
                  aria-label={ACCENT_LABEL[accent]}
                  aria-pressed={selected}
                  data-ws-swatch={accent}
                  onClick={() => {
                    updateWorkspace(menuWs.id, { accent });
                  }}
                >
                  {selected ? <IconCheck size={10} /> : null}
                </button>
              );
            })}
          </div>

          <div className={s.wsMenuDivider} />

          <button
            type="button"
            role="menuitem"
            className={s.wsMenuRow}
            data-ws-action="rename"
            onClick={() => {
              setMenuAnchor(null);
              setConfirmDeleteId(null);
              setRenameValue(menuWs.name);
              setRenamingId(menuWs.id);
            }}
          >
            <IconPencil size={13} />
            <span>Rename</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className={s.wsMenuRow}
            data-ws-action="settings"
            onClick={() => {
              setMenuAnchor(null);
              setConfirmDeleteId(null);
              navigate(`${routes.workspace(menuWs.id)}?settings=1`);
            }}
          >
            <IconSettings size={13} />
            <span>Settings</span>
          </button>

          <div className={s.wsMenuDivider} />

          <button
            type="button"
            role="menuitem"
            className={[s.wsMenuRow, s.wsMenuDanger].join(' ')}
            data-ws-action="delete"
            onClick={() => handleDeleteWorkspace(menuWs)}
          >
            <IconTrash size={13} />
            <span>{confirmDeleteId === menuWs.id ? 'Confirm delete' : 'Delete workspace'}</span>
          </button>
        </div>
      ) : null}

      <nav className={s.railNav} aria-label="Library">
        <RailItem
          label="Coworkers"
          path={routes.coworkers()}
          icon={<IconCoworker />}
          active={pathname.startsWith('/coworkers')}
          collapsed={visualCollapsed}
        />
        <RailItem
          label="Artifacts"
          path={routes.artifacts()}
          icon={<IconLayers />}
          active={pathname.startsWith('/artifacts')}
          collapsed={visualCollapsed}
        />
        <RailItem
          label="Notes"
          path={routes.notes()}
          icon={<IconNotes />}
          active={pathname.startsWith('/notes')}
          collapsed={visualCollapsed}
        />
      </nav>

      <nav className={s.railNav} aria-label="Conversations">
        <RailItem
          label="Chat"
          path={routes.chat()}
          icon={<IconChat />}
          active={pathname.startsWith('/chat')}
          collapsed={visualCollapsed}
        />
      </nav>

      <div className={s.railFoot}>
        <RailCustom
          collapsed={visualCollapsed}
          materialsPath={materialsPath}
          materialsTitle="No workspace yet — create one first."
          onOpenChange={setCustomMenuOpen}
        />
        <button
          type="button"
          className={[s.profile, userMenuPos ? s.profileOpen : ''].join(' ').trim()}
          onClick={(e) => {
            if (userMenuPos) {
              setUserMenuPos(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            setUserMenuPos({
              bottom: Math.max(12, window.innerHeight - rect.top + 8),
              left: Math.max(8, rect.left),
            });
          }}
          aria-label="Account and settings menu"
          aria-haspopup="menu"
          aria-expanded={Boolean(userMenuPos)}
          data-rail-user
          title={`${displayNameOf(user, USER.name)} · ${USER.plan} plan`}
        >
          <span className={s.avatar}>{USER.initials.slice(0, 1)}</span>
          {visualCollapsed ? null : (
            <span className={s.profileText}>
              <span className={s.profileName}>{displayNameOf(user, USER.name)}</span>
              <span className={s.profileMeta}>Personal · {USER.plan}</span>
            </span>
          )}
          {visualCollapsed ? null : (
            <span className={s.profileMore} aria-hidden>
              <IconMore size={14} />
            </span>
          )}
        </button>
      </div>

      {/* Floating account menu above bottom-left User Block: User Profile vs Settings */}
      {userMenuPos ? (
        <div
          ref={userMenuRef}
          className={[s.userMenu, 'glass'].join(' ')}
          role="menu"
          aria-label="Account menu"
          data-user-menu
          style={{ bottom: userMenuPos.bottom, left: userMenuPos.left }}
        >
          <div className={s.userMenuHead}>
            <span className={s.userMenuName}>{displayNameOf(user, USER.name)}</span>
            <span className={s.userMenuEmail}>{USER.email}</span>
          </div>

          <div className={s.wsMenuDivider} />

          <button
            type="button"
            role="menuitem"
            className={s.wsMenuRow}
            data-user-menu-profile
            onClick={() => {
              setUserMenuPos(null);
              navigate(routes.user('identity'));
            }}
          >
            <IconAccount size={14} />
            <span>User profile</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className={s.wsMenuRow}
            data-user-menu-settings
            onClick={() => {
              setUserMenuPos(null);
              navigate(routes.settings('general'));
            }}
          >
            <IconSettings size={14} />
            <span>Settings</span>
            <span className={s.userMenuShortcut}>Ctrl ,</span>
          </button>

          <div className={s.wsMenuDivider} />

          <button
            type="button"
            role="menuitem"
            className={s.wsMenuRow}
            disabled
            title="No auth service is connected in local dev mode."
          >
            <span>Sign out</span>
          </button>
        </div>
      ) : null}
      </aside>
    </div>
  );
}
