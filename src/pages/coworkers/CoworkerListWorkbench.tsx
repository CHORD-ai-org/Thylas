import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { getWorkspace } from '../../data/selectors';
import { routes } from '../../lib/routes';
import {
  addContextSource,
  conversationsForCoworker,
  openConversation,
  removeContextSource,
  setDock,
  useChat,
} from '../../state/chat';
import { setCoworkerStatus } from '../../state/coworkers';
import { resolvePinnedIds, togglePinCoworker, useCoworkerDirectoryUi } from '../../state/coworkersUi';
import { pushToast } from '../../state/toast';
import { useWorkspaces } from '../../state/workspaces';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { IconChevron, IconPlus, IconSettings } from '../../components/icons';
import { Button, EmptyState, IconButton } from '../../components/ui';
import { ThreadsMenu } from '../chat/ThreadsMenu';
import { CollaborationGraphLens } from './CollaborationGraphLens';
import { CoworkerRosterPane, type RosterStatusFilter } from './CoworkerRosterPane';
import { CoworkerStreamPane, PinnedArtifactLinks, formatThreadMarkdown } from './CoworkerStreamPane';
import { GovernanceDrawer } from './GovernanceDrawer';
import { MemoryMapLens } from './MemoryMapLens';
import { WorkFootprintLens } from './WorkFootprintLens';
import s from './coworkerList.module.css';

type DeskPaneMode = 'chat' | 'footprint' | 'memory' | 'collaboration';

function parseDeskPane(raw: string | null): DeskPaneMode {
  if (raw === 'footprint' || raw === 'memory' || raw === 'collaboration') return raw;
  return 'chat';
}

export function CoworkerListWorkbench({
  allCoworkers,
  onSwitchMode,
  onSwitchPerspective,
}: {
  allCoworkers: readonly Coworker[];
  onSwitchMode: (mode: 'list' | 'grid') => void;
  onSwitchPerspective: (p: 'coworkers' | 'teams') => void;
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const chat = useChat();
  const ui = useCoworkerDirectoryUi();
  const workspaces = useWorkspaces();

  const [filter, setFilter] = useState<RosterStatusFilter>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'roster' | 'desk'>('roster');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [threadsMenuOpen, setThreadsMenuOpen] = useState(false);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [workspaceOverride, setWorkspaceOverride] = useState<Record<string, string>>({});

  const headRef = useRef<HTMLElement>(null);

  const visibleCoworkers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCoworkers.filter((cw) => {
      if (filter !== 'all' && cw.status !== filter) return false;
      if (!q) return true;
      const wsNames = cw.memberships.map((m) => getWorkspace(m.wsId)?.name ?? m.wsId).join(' ');
      return `${cw.name} ${cw.description} ${cw.responsibilities.forWork} ${wsNames}`
        .toLowerCase()
        .includes(q);
    });
  }, [allCoworkers, filter, query]);

  const pinnedIds = useMemo(() => resolvePinnedIds(allCoworkers, ui), [allCoworkers, ui]);

  const urlCwId = searchParams.get('cw');
  const urlThreadId = searchParams.get('thread');
  const deskPane = parseDeskPane(searchParams.get('pane'));

  /* Selected coworker resolves from URL truth first, falling back to first visible/pinned. */
  const selectedCoworker: Coworker | null = useMemo(() => {
    if (urlCwId) {
      const exact = allCoworkers.find((c) => c.id === urlCwId);
      if (exact) return exact;
    }
    const firstPinned = pinnedIds
      .map((id) => visibleCoworkers.find((c) => c.id === id))
      .find((c): c is Coworker => Boolean(c));
    return firstPinned ?? visibleCoworkers[0] ?? allCoworkers[0] ?? null;
  }, [urlCwId, allCoworkers, pinnedIds, visibleCoworkers]);

  const coworkerThreads = useMemo(
    () => (selectedCoworker ? conversationsForCoworker(chat.conversations, selectedCoworker) : []),
    [chat.conversations, selectedCoworker],
  );

  /* Active thread: '__draft__' means fresh empty thread; otherwise URL match or newest active thread. */
  const activeThread = useMemo(() => {
    if (!selectedCoworker) return null;
    if (urlThreadId === 'new') return null;
    if (urlThreadId) {
      const exact = coworkerThreads.find((c) => c.id === urlThreadId);
      if (exact) return exact;
    }
    return coworkerThreads.find((c) => !c.archivedAt) ?? coworkerThreads[0] ?? null;
  }, [selectedCoworker, urlThreadId, coworkerThreads]);

  /* Active workspace scope for this coworker. */
  const activeWorkspaceId = useMemo(() => {
    if (!selectedCoworker) return workspaces[0]?.id ?? 'ws-research';
    const override = workspaceOverride[selectedCoworker.id];
    if (override) return override;
    const threadWs = activeThread?.context.find((c) => c.kind === 'workspace')?.sourceId;
    if (threadWs) return threadWs;
    return selectedCoworker.memberships[0]?.wsId ?? workspaces[0]?.id ?? 'ws-research';
  }, [selectedCoworker, workspaceOverride, activeThread, workspaces]);

  const activeWorkspace = getWorkspace(activeWorkspaceId);

  /* Close header popovers on outside click / Escape. */
  useEffect(() => {
    if (!threadsMenuOpen && !scopeMenuOpen && !briefOpen && !shareOpen) return;
    const onDown = (e: MouseEvent) => {
      if (headRef.current?.contains(e.target as Node)) return;
      setThreadsMenuOpen(false);
      setScopeMenuOpen(false);
      setBriefOpen(false);
      setShareOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setThreadsMenuOpen(false);
        setScopeMenuOpen(false);
        setBriefOpen(false);
        setShareOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [threadsMenuOpen, scopeMenuOpen, briefOpen, shareOpen]);

  const updateParams = (patch: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace });
  };

  /* Keyboard shortcuts: ⌘F roster search, Alt+↑/↓ switch colleague, ⌘1-4 switch lens. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['1', '2', '3', '4'].includes(e.key)) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        const panes: DeskPaneMode[] = ['chat', 'footprint', 'memory', 'collaboration'];
        const next = panes[Number(e.key) - 1]!;
        updateParams({ pane: next === 'chat' ? null : next }, true);
        return;
      }
      if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        if (visibleCoworkers.length < 2 || !selectedCoworker) return;
        e.preventDefault();
        const ordered = [
          ...pinnedIds
            .map((id) => visibleCoworkers.find((c) => c.id === id))
            .filter((c): c is Coworker => Boolean(c)),
          ...visibleCoworkers.filter((c) => !pinnedIds.includes(c.id)),
        ];
        const idx = ordered.findIndex((c) => c.id === selectedCoworker.id);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const next = ordered[(idx + delta + ordered.length) % ordered.length];
        if (next) {
          updateParams({ cw: next.id, thread: null });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const closeAllHeaderMenus = () => {
    setThreadsMenuOpen(false);
    setScopeMenuOpen(false);
    setBriefOpen(false);
    setShareOpen(false);
  };

  const handleSelectCoworker = (id: string) => {
    closeAllHeaderMenus();
    updateParams({ cw: id, thread: null });
    setMobileView('desk');
  };

  const handleNewThreadFor = (cwId: string) => {
    closeAllHeaderMenus();
    updateParams({ cw: cwId, thread: 'new', pane: null });
    setMobileView('desk');
  };

  const handleTogglePin = (id: string) => {
    const target = allCoworkers.find((c) => c.id === id);
    const nowPinned = togglePinCoworker(id, allCoworkers);
    if (target) {
      pushToast({
        message: nowPinned ? `Pinned ${target.name} to top` : `Unpinned ${target.name}`,
        tone: 'plain',
      });
    }
  };

  const handleToggleStatus = (cw: Coworker) => {
    const prev = cw.status;
    const next = cw.status === 'active' ? 'paused' : 'active';
    setCoworkerStatus(cw.id, next);
    pushToast({
      message: `${cw.name} is now ${next}`,
      tone: next === 'active' ? 'ok' : 'warn',
      action: {
        label: 'Undo',
        onClick: () => setCoworkerStatus(cw.id, prev),
      },
    });
  };

  const handleSelectWorkspaceScope = (wsId: string) => {
    if (!selectedCoworker) return;
    setWorkspaceOverride((prev) => ({ ...prev, [selectedCoworker.id]: wsId }));
    if (activeThread) {
      const ws = getWorkspace(wsId);
      const existingWs = activeThread.context.find((c) => c.kind === 'workspace');
      if (existingWs) removeContextSource(activeThread.id, existingWs.id);
      if (ws) addContextSource(activeThread.id, { kind: 'workspace', sourceId: ws.id, name: ws.name });
    }
    setScopeMenuOpen(false);
  };

  const copyThreadMarkdown = () => {
    if (!selectedCoworker || !activeThread || activeThread.messages.length === 0) return;
    const md = formatThreadMarkdown(selectedCoworker, activeThread);
    void navigator.clipboard?.writeText(md).then(() => {
      pushToast({ message: 'Copied thread as Markdown', tone: 'ok' });
    });
    setShareOpen(false);
  };

  return (
    <div
      className={s.workbench}
      data-coworker-list-workbench
      data-mobile-view={mobileView}
    >
      <CoworkerRosterPane
        coworkers={visibleCoworkers}
        allCoworkers={allCoworkers}
        pinnedIds={pinnedIds}
        selectedId={selectedCoworker?.id ?? null}
        conversations={chat.conversations}
        filter={filter}
        query={query}
        searchOpen={searchOpen}
        onSelect={handleSelectCoworker}
        onFilterChange={setFilter}
        onQueryChange={setQuery}
        onSearchOpenChange={setSearchOpen}
        onTogglePin={handleTogglePin}
        onNewThread={handleNewThreadFor}
        onToggleStatus={handleToggleStatus}
        onOpenConfig={(id) => {
          updateParams({ cw: id });
          setDrawerOpen(true);
        }}
        onOpenFullStudio={(id) => navigate(routes.coworker(id))}
        onSwitchMode={onSwitchMode}
        onSwitchPerspective={onSwitchPerspective}
      />

      <section className={s.deskPane} aria-label="Coworker workspace" data-coworker-desk>
        {!selectedCoworker ? (
          <div style={{ margin: 'auto', padding: 24 }}>
            <EmptyState
              title="No coworker selected"
              hint="Create your first coworker to start a persistent working relationship."
              action={
                <Button size="sm" variant="primary" onClick={() => navigate(routes.coworkerNew())}>
                  Create Coworker
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Three-part Floating Desk Header */}
            <header
              ref={headRef}
              className={[s.deskHead, deskPane !== 'chat' ? s.deskHeadBorder : ''].join(' ').trim()}
            >
              {/* Left: Mobile back + Thread Switcher + New Thread + Workspace Scope */}
              <div className={s.deskHeadLeft}>
                <IconButton
                  label="Back to coworkers"
                  className={s.mobileBackBtn}
                  onClick={() => setMobileView('roster')}
                >
                  <IconChevron size={14} dir="left" />
                </IconButton>

                {deskPane === 'chat' ? (
                  <>
                    <button
                      type="button"
                      className={s.threadTrigger}
                      aria-expanded={threadsMenuOpen}
                      title="Switch or manage threads with this coworker"
                      onClick={() => {
                        setScopeMenuOpen(false);
                        setBriefOpen(false);
                        setShareOpen(false);
                        setThreadsMenuOpen((v) => !v);
                      }}
                      data-coworker-threads-trigger
                    >
                      <span className={s.threadTriggerText}>
                        {activeThread ? activeThread.title : 'New thread'}
                      </span>
                      <IconChevron size={11} dir={threadsMenuOpen ? 'down' : 'right'} />
                    </button>

                    <IconButton
                      label={`New thread with ${selectedCoworker.name}`}
                      onClick={() => handleNewThreadFor(selectedCoworker.id)}
                      data-coworker-new-thread
                    >
                      <IconPlus size={13} />
                    </IconButton>

                    {threadsMenuOpen ? (
                      <ThreadsMenu
                        conversations={coworkerThreads}
                        activeId={activeThread?.id ?? null}
                        onSelect={(id) => updateParams({ thread: id })}
                        onNew={() => handleNewThreadFor(selectedCoworker.id)}
                        onDeleteActive={() => updateParams({ thread: null }, true)}
                        onClose={() => setThreadsMenuOpen(false)}
                      />
                    ) : null}
                  </>
                ) : null}

                {selectedCoworker.memberships.length > 0 ? (
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      className={s.scopePill}
                      aria-expanded={scopeMenuOpen}
                      title={`Workspace scope (${activeWorkspace?.name ?? activeWorkspaceId})`}
                      onClick={() => {
                        setThreadsMenuOpen(false);
                        setBriefOpen(false);
                        setShareOpen(false);
                        setScopeMenuOpen((v) => !v);
                      }}
                    >
                      {activeWorkspace?.name ?? activeWorkspaceId}
                    </button>
                    {scopeMenuOpen ? (
                      <div className={[s.scopePopover, 'glass'].join(' ')} role="menu" aria-label="Workspace scope">
                        <p className={s.popoverSectionTitle}>Granted workspaces</p>
                        {selectedCoworker.memberships.map((m) => {
                          const ws = getWorkspace(m.wsId);
                          return (
                            <button
                              key={m.wsId}
                              type="button"
                              role="menuitem"
                              className={s.menuRow}
                              onClick={() => handleSelectWorkspaceScope(m.wsId)}
                            >
                              <span style={{ flex: 1 }}>{ws?.name ?? m.wsId}</span>
                              {m.wsId === activeWorkspaceId ? <span className={s.rowTime}>active</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Center: Signature Floating Identity Pill */}
              <div className={s.deskHeadCenter}>
                <button
                  type="button"
                  className={[s.identityPill, 'glass'].join(' ')}
                  aria-expanded={briefOpen}
                  onClick={() => {
                    setThreadsMenuOpen(false);
                    setScopeMenuOpen(false);
                    setShareOpen(false);
                    setBriefOpen((v) => !v);
                  }}
                  data-identity-pill
                >
                  <span className={s.identityAvatarClip}>
                    <CoworkerAvatar id={selectedCoworker.id} size={22} />
                  </span>
                  <span>{selectedCoworker.name}</span>
                  <span className={s.identityStatusDot} data-status={selectedCoworker.status} />
                </button>

                {briefOpen ? (
                  <div
                    className={[s.briefPopover, 'glass'].join(' ')}
                    role="dialog"
                    aria-label={`${selectedCoworker.name} standing brief`}
                    data-brief-popover
                  >
                    <div className={s.briefPopHead}>
                      <span className={s.rowAvatarBox}>
                        <span className={s.rowAvatarClip}>
                          <CoworkerAvatar id={selectedCoworker.id} size={38} />
                        </span>
                      </span>
                      <div>
                        <div className={s.briefPopName}>{selectedCoworker.name}</div>
                        <div className={s.briefPopMeta}>
                          {selectedCoworker.status} · {selectedCoworker.memberships.length} workspace
                          {selectedCoworker.memberships.length === 1 ? '' : 's'} · Mind v
                          {selectedCoworker.mindFramework?.version ?? 1}
                        </div>
                      </div>
                    </div>

                    <div className={s.briefPopSection}>
                      <span className={s.briefPopLabel}>Responsible for</span>
                      <p className={s.briefPopBody}>
                        {selectedCoworker.responsibilities.forWork || selectedCoworker.description}
                      </p>
                    </div>

                    {selectedCoworker.responsibilities.notFor ? (
                      <div className={s.briefPopSection}>
                        <span className={s.briefPopLabel}>Not responsible for</span>
                        <p className={s.briefPopBody}>{selectedCoworker.responsibilities.notFor}</p>
                      </div>
                    ) : null}

                    {selectedCoworker.pinnedArtifactIds.length > 0 ? (
                      <div className={s.briefPopSection}>
                        <span className={s.briefPopLabel}>Pinned artifacts</span>
                        <PinnedArtifactLinks ids={selectedCoworker.pinnedArtifactIds} />
                      </div>
                    ) : null}

                    <div className={s.briefPopActions}>
                      <Button
                        size="sm"
                        onClick={() => {
                          handleToggleStatus(selectedCoworker);
                          setBriefOpen(false);
                        }}
                      >
                        {selectedCoworker.status === 'active' ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setBriefOpen(false);
                          setDrawerOpen(true);
                        }}
                      >
                        Configure
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(routes.coworker(selectedCoworker.id))}
                      >
                        Full Studio ↗
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right: Embedded Lenses Switcher + Configure + Share Pill */}
              <div className={s.deskHeadRight}>
                <div className={s.paneSwitch} role="tablist" aria-label="Coworker desk view">
                  {(
                    [
                      ['chat', 'Chat'],
                      ['footprint', 'Footprint'],
                      ['memory', 'Memory'],
                      ['collaboration', 'Graph'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={deskPane === id}
                      className={[s.paneBtn, deskPane === id ? s.paneBtnOn : ''].join(' ').trim()}
                      data-desk-pane={id}
                      onClick={() => updateParams({ pane: id === 'chat' ? null : id }, true)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <IconButton
                  label={`Configure ${selectedCoworker.name}`}
                  onClick={() => setDrawerOpen(true)}
                  data-coworker-config
                >
                  <IconSettings size={15} />
                </IconButton>

                <button
                  type="button"
                  className={s.sharePill}
                  aria-expanded={shareOpen}
                  onClick={() => {
                    setThreadsMenuOpen(false);
                    setScopeMenuOpen(false);
                    setBriefOpen(false);
                    setShareOpen((v) => !v);
                  }}
                  data-coworker-share
                >
                  Share
                </button>

                {shareOpen ? (
                  <div className={[s.sharePopover, 'glass'].join(' ')} role="menu" aria-label="Share and handoff">
                    <button
                      type="button"
                      role="menuitem"
                      className={s.menuRow}
                      disabled={!activeThread || activeThread.messages.length === 0}
                      onClick={copyThreadMarkdown}
                    >
                      Copy thread Markdown
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={s.menuRow}
                      disabled={!activeThread}
                      onClick={() => {
                        if (activeThread) {
                          openConversation(activeThread.id);
                          setDock(true);
                        }
                        setShareOpen(false);
                      }}
                    >
                      Open in ChatDock (⌘J)
                    </button>
                    <div className={s.menuDivider} />
                    <button
                      type="button"
                      role="menuitem"
                      className={s.menuRow}
                      onClick={() => {
                        updateParams({ pane: 'collaboration' }, true);
                        setShareOpen(false);
                      }}
                    >
                      Handoff & topology…
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={s.menuRow}
                      onClick={() => {
                        setShareOpen(false);
                        navigate(routes.coworker(selectedCoworker.id));
                      }}
                    >
                      Open full Studio ↗
                    </button>
                  </div>
                ) : null}
              </div>
            </header>

            {/* Desk Body: Live Stream or Embedded Visual Lens */}
            {deskPane === 'chat' ? (
              <CoworkerStreamPane
                coworker={selectedCoworker}
                conversation={activeThread}
                workspaceId={activeWorkspaceId}
                onConversationCreated={(newId) => updateParams({ thread: newId }, true)}
                onResumeCoworker={() => handleToggleStatus(selectedCoworker)}
              />
            ) : (
              <div className={s.lensScroll}>
                {deskPane === 'footprint' ? (
                  <WorkFootprintLens
                    coworker={selectedCoworker}
                    onOpenConfig={() => setDrawerOpen(true)}
                  />
                ) : deskPane === 'memory' ? (
                  <MemoryMapLens coworker={selectedCoworker} />
                ) : (
                  <CollaborationGraphLens coworker={selectedCoworker} />
                )}
              </div>
            )}
          </>
        )}
      </section>

      {selectedCoworker ? (
        <GovernanceDrawer
          coworker={selectedCoworker}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}
    </div>
  );
}
