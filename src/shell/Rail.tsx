import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { routes, switchWorkspace } from '../lib/routes';
import { processesIn } from '../data/selectors';
import { USER } from '../data/mock';
import {
  MAX_WORKSPACE_NAME,
  createWorkspace,
  useWorkspaces,
  workspaceAccentOf,
} from '../state/workspaces';
import { pushToast } from '../state/toast';
import { useCompute } from '../state/compute';
import { displayNameOf, useUser } from '../state/user';
import type { Workspace } from '../data/types';
import { useApp } from '../state/app';
import { Button, IconButton, Tooltip } from '../components/ui';
import {
  IconBoards,
  IconCard,
  IconChat,
  IconCheck,
  IconChevron,
  IconCompute,
  IconConnect,
  IconFiles,
  IconLayers,
  IconCoworker,
  IconNotes,
  IconOverview,
  IconProcesses,
  IconPlus,
  IconRecently,
  IconSearch,
  IconSkill,
} from '../components/icons';
import s from './shell.module.css';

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
  const [lastWsId, setLastWsId] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);

  const routeWs = workspaces.find((w) => pathname.startsWith(`/w/${w.id}`)) ?? null;
  const activeWsObj =
    routeWs ?? workspaces.find((w) => w.id === lastWsId) ?? workspaces[0] ?? null;

  useEffect(() => {
    if (routeWs) setLastWsId(routeWs.id);
  }, [routeWs]);

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
        setCreating(false);
        setCreateErr(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSwitcherOpen(false);
        setCreating(false);
        setCreateErr(null);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [switcherOpen]);

  useEffect(() => {
    if (creating) createInputRef.current?.focus();
  }, [creating]);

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
    setSwitcherOpen(false);
    setLastWsId(res.workspace.id);
    pushToast({ message: `Created workspace “${res.workspace.name}”`, tone: 'ok' });
    navigate(routes.workspace(res.workspace.id));
  };

  /* One arrow-key model for the whole rail: ↓↑ between siblings, → expands a
     workspace, ← collapses it, Home/End jump. Buttons keep their native
     Enter/Space activation, so nothing here invents a keyboard protocol. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-rail-item]'));
    const here = items.indexOf(document.activeElement as HTMLElement);
    if (here === -1) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, here + 1) : Math.max(0, here - 1);
      items[next]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      (e.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const row = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-ws-row]');
      if (!row) return;
      const expanded = row.getAttribute('aria-expanded') === 'true';
      if ((e.key === 'ArrowRight' && !expanded) || (e.key === 'ArrowLeft' && expanded)) {
        e.preventDefault();
        row.click();
      }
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
        {/* Compute is not a workspace room: a machine is where work runs, and a
            machine does not belong to one workspace. */}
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

      <div className={s.railSection} ref={switcherRef}>
        {railCollapsed ? (
          <>
            <div className={s.railRule} />
            {activeWsObj ? (
              <Tooltip label={`Workspace: ${activeWsObj.name}`} side="right">
                <button
                  type="button"
                  className={[s.wsSwitcher, routeWs ? s.wsActive : ''].join(' ').trim()}
                  data-ws-switcher
                  onClick={() => navigate(routes.workspace(activeWsObj.id))}
                  aria-label={`Workspace ${activeWsObj.name}`}
                >
                  <span
                    className={s.wsMonogram}
                    style={{ '--ws-hue': `var(--cover-${workspaceAccentOf(activeWsObj)})` } as React.CSSProperties}
                  >
                    {activeWsObj.name.slice(0, 1).toUpperCase()}
                  </span>
                </button>
              </Tooltip>
            ) : null}
          </>
        ) : (
          <>
            <div className={s.railLabelLine}>
              <span>Workspace</span>
              <span className={s.railCount}>{workspaces.length}</span>
            </div>

            {activeWsObj ? (
              <div className={s.wsSwitcherWrap}>
                <button
                  type="button"
                  className={[s.wsSwitcher, switcherOpen ? s.wsSwitcherOpen : ''].join(' ').trim()}
                  data-ws-switcher
                  aria-haspopup="menu"
                  aria-expanded={switcherOpen}
                  onClick={() => setSwitcherOpen((v) => !v)}
                >
                  <span
                    className={s.wsMonogram}
                    style={{ '--ws-hue': `var(--cover-${workspaceAccentOf(activeWsObj)})` } as React.CSSProperties}
                  >
                    {activeWsObj.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className={s.wsSwitcherMeta}>
                    <span className={s.wsName}>{activeWsObj.name}</span>
                  </span>
                  {needsYou(activeWsObj) > 0 ? (
                    <span className={s.wsPending} title={`${needsYou(activeWsObj)} need you`} />
                  ) : null}
                  <span className={s.wsChevron} data-open={switcherOpen || undefined}>
                    <IconChevron dir="down" size={11} />
                  </span>
                </button>

                {switcherOpen ? (
                  <div className={[s.wsPopover, 'glass'].join(' ')} role="menu" data-ws-popover>
                    <div className={s.wsPopoverHead}>Switch workspace</div>
                    <div className={s.wsPopoverList}>
                      {workspaces.map((ws) => {
                        const isCurrent = ws.id === activeWsObj.id;
                        const pending = needsYou(ws);
                        return (
                          <button
                            key={ws.id}
                            type="button"
                            role="menuitem"
                            className={[s.wsPopoverRow, isCurrent ? s.wsPopoverRowOn : ''].join(' ').trim()}
                            data-ws-row={ws.id}
                            onClick={() => {
                              setSwitcherOpen(false);
                              setLastWsId(ws.id);
                              navigate(switchWorkspace(pathname, ws.id));
                            }}
                          >
                            <span
                              className={s.wsMonogram}
                              style={{ '--ws-hue': `var(--cover-${workspaceAccentOf(ws)})` } as React.CSSProperties}
                            >
                              {ws.name.slice(0, 1).toUpperCase()}
                            </span>
                            <span className={s.wsPopoverCopy}>
                              <span className={s.wsPopoverName}>{ws.name}</span>
                              <span className={s.wsPopoverSub}>
                                {ws.scope === 'org' ? `Shared · ${ws.members} members` : 'Personal'}
                              </span>
                            </span>
                            {pending > 0 ? <span className={s.wsPending} /> : null}
                            {isCurrent ? (
                              <span className={s.wsCheck} aria-hidden>
                                <IconCheck size={12} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    <div className={s.wsPopoverFoot}>
                      {creating ? (
                        <form className={s.wsInlineForm} onSubmit={submitNewWorkspace}>
                          <input
                            ref={createInputRef}
                            className={s.wsInlineInput}
                            value={newName}
                            maxLength={MAX_WORKSPACE_NAME}
                            placeholder="Workspace name…"
                            aria-label="New workspace name"
                            onChange={(e) => {
                              setNewName(e.target.value);
                              if (createErr) setCreateErr(null);
                            }}
                          />
                          {createErr ? <span className={s.wsInlineErr}>{createErr}</span> : null}
                          <div className={s.wsInlineActions}>
                            <Button type="submit" size="sm" variant="primary">
                              Create
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setCreating(false);
                                setNewName('');
                                setCreateErr(null);
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            className={s.wsPopoverAction}
                            data-ws-create-inline
                            onClick={() => setCreating(true)}
                          >
                            <IconPlus size={12} />
                            <span>New workspace</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={s.wsPopoverAction}
                            onClick={() => {
                              setSwitcherOpen(false);
                              navigate(`${routes.workspace(activeWsObj.id)}?settings=1`);
                            }}
                          >
                            <span>Workspace settings</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : null}

                <div className={s.roomsScoped} aria-label={`${activeWsObj.name} rooms`}>
                  <RailItem
                    label="Home"
                    path={routes.workspace(activeWsObj.id)}
                    icon={<IconOverview />}
                    active={
                      pathname === routes.workspace(activeWsObj.id) ||
                      pathname === `${routes.workspace(activeWsObj.id)}/`
                    }
                    collapsed={false}
                  />
                  <RailItem
                    label="Projects"
                    path={routes.projects(activeWsObj.id)}
                    icon={<IconCard />}
                    active={
                      pathname.startsWith(routes.projects(activeWsObj.id)) ||
                      pathname.startsWith(`/w/${activeWsObj.id}/p/`)
                    }
                    collapsed={false}
                  />
                  <RailItem
                    label="Files"
                    path={routes.files(activeWsObj.id)}
                    icon={<IconFiles />}
                    active={pathname.startsWith(routes.files(activeWsObj.id))}
                    collapsed={false}
                  />
                  <RailItem
                    label="Whiteboard"
                    path={routes.boards(activeWsObj.id)}
                    icon={<IconBoards />}
                    active={pathname.startsWith(routes.boards(activeWsObj.id))}
                    collapsed={false}
                  />
                  <RailItem
                    label="Processes"
                    path={routes.processes(activeWsObj.id)}
                    icon={<IconProcesses />}
                    active={pathname.startsWith(routes.processes(activeWsObj.id))}
                    collapsed={false}
                    trailing={
                      needsYou(activeWsObj) > 0 ? (
                        <span className={s.railDot} title={`${needsYou(activeWsObj)} need you`} />
                      ) : undefined
                    }
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={s.wsPopoverAction}
                onClick={() => navigate(`${routes.overview()}?new=1`)}
              >
                <IconPlus size={12} />
                <span>Create workspace</span>
              </button>
            )}
          </>
        )}
      </div>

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
          className={s.profile}
          onClick={() => navigate(routes.user())}
          aria-label="User profile"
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
        </button>
      </div>
    </aside>
  );
}
