import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { processesIn } from '../data/selectors';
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
import { useCompute } from '../state/compute';
import { displayNameOf, useUser } from '../state/user';
import type { Workspace, WorkspaceAccent } from '../data/types';
import { useApp } from '../state/app';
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
  IconLayers,
  IconMore,
  IconNotes,
  IconOverview,
  IconPencil,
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
  path,
  icon,
  active,
  trailing,
  collapsed,
}: {
  label: string;
  path: string;
  icon: React.ReactNode;
  active: boolean;
  trailing?: React.ReactNode;
  collapsed: boolean;
}) {
  const navigate = useNavigate();
  const btn = (
    <button
      type="button"
      className={[s.railItem, active ? s.railActive : ''].join(' ')}
      data-rail-item={path}
      onClick={() => navigate(path)}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
    >
      <span className={s.railIcon}>{icon}</span>
      {collapsed ? null : <span className={s.railLabel}>{label}</span>}
      {collapsed ? null : trailing}
    </button>
  );
  return collapsed ? (
    <Tooltip label={label} side="right">
      {btn}
    </Tooltip>
  ) : (
    btn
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
}: {
  collapsed: boolean;
  materialsPath: string | null;
  materialsTitle: string;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div className={s.railCustom} data-rail-custom>
      <button
        type="button"
        className={[s.railItem, open ? s.railActive : ''].join(' ')}
        data-rail-item="/custom"
        onClick={() => setOpen((v) => !v)}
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
              setOpen(false);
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
              setOpen(false);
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
  const { railCollapsed, toggleRail, openPalette } = useApp();
  const workspaces = useWorkspaces();
  /* Subscribed so the rail follows a machine being added or removed. */
  useCompute();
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

  const createInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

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

  /* Standard desktop shortcut: Ctrl+, / Cmd+, opens Settings Studio. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setUserMenuPos(null);
        navigate(routes.settings());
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
    <aside className={s.rail} data-collapsed={railCollapsed || undefined} onKeyDown={onKeyDown}>
      <div className={s.brand}>
        <button
          type="button"
          className={s.brandToggle}
          onClick={toggleRail}
          aria-label="Toggle sidebar"
          data-rail-brand
          title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <span className={s.brandMark} aria-hidden>
            τ
          </span>
          {railCollapsed ? null : <span className={s.brandName}>Thylas</span>}
        </button>
        {railCollapsed ? null : (
          <span className={s.brandActions}>
            <IconButton label="Search or jump to (Ctrl K)" onClick={openPalette}>
              <IconSearch />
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
          collapsed={railCollapsed}
        />
        <RailItem
          label="Recently"
          path={routes.recently()}
          icon={<IconRecently />}
          active={pathname === routes.recently()}
          collapsed={railCollapsed}
        />
        <RailItem
          label="Compute"
          path={routes.compute()}
          icon={<IconCompute />}
          active={pathname.startsWith('/compute')}
          collapsed={railCollapsed}
        />
        <RailItem
          label="Connect"
          path={routes.connect()}
          icon={<IconConnect />}
          active={pathname.startsWith('/connect')}
          collapsed={railCollapsed}
        />
      </nav>

      {/* ChatGPT Projects-style Workspaces section */}
      <div className={s.railSection} data-ws-section>
        {railCollapsed ? (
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
                    toggleRail();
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
          collapsed={railCollapsed}
        />
        <RailItem
          label="Artifacts"
          path={routes.artifacts()}
          icon={<IconLayers />}
          active={pathname.startsWith('/artifacts')}
          collapsed={railCollapsed}
        />
        <RailItem
          label="Notes"
          path={routes.notes()}
          icon={<IconNotes />}
          active={pathname.startsWith('/notes')}
          collapsed={railCollapsed}
        />
      </nav>

      <nav className={s.railNav} aria-label="Conversations">
        <RailItem
          label="Chat"
          path={routes.chat()}
          icon={<IconChat />}
          active={pathname.startsWith('/chat')}
          collapsed={railCollapsed}
        />
      </nav>

      <div className={s.railFoot}>
        <RailCustom
          collapsed={railCollapsed}
          materialsPath={materialsPath}
          materialsTitle="No workspace yet — create one first."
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
          {railCollapsed ? null : (
            <span className={s.profileText}>
              <span className={s.profileName}>{displayNameOf(user, USER.name)}</span>
              <span className={s.profileMeta}>Personal · {USER.plan}</span>
            </span>
          )}
          {railCollapsed ? null : (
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
  );
}
