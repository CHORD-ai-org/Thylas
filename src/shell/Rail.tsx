import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { routes, switchWorkspace } from '../lib/routes';
import { processesIn } from '../data/selectors';
import { USER } from '../data/mock';
import { useWorkspaces } from '../state/workspaces';
import { useCompute } from '../state/compute';
import { displayNameOf, useUser } from '../state/user';
import type { Workspace } from '../data/types';
import { useApp } from '../state/app';
import { IconButton } from '../components/ui';
import {
  IconBoards,
  IconCard,
  IconChat,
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
  return (
    <button
      type="button"
      className={[s.railItem, active ? s.railActive : ''].join(' ')}
      data-rail-item={path}
      onClick={() => navigate(path)}
      title={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
    >
      <span className={s.railIcon}>{icon}</span>
      {collapsed ? null : <span className={s.railLabel}>{label}</span>}
      {collapsed ? null : trailing}
    </button>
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
  const [open, setOpen] = useState<string[]>([]);
  const [sectionOpen, setSectionOpen] = useState(true);

  const activeWs = workspaces.find((w) => pathname.startsWith(`/w/${w.id}`))?.id ?? null;

  const isOpen = (id: string) => id === activeWs || open.includes(id);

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

      <div className={s.railSection}>
        {railCollapsed ? (
          <div className={s.railRule} />
        ) : (
          <div className={s.railLabelLine}>
            <button
              type="button"
              className={s.sectionToggle}
              aria-expanded={sectionOpen}
              onClick={() => setSectionOpen((v) => !v)}
              data-ws-section
            >
              <IconChevron dir={sectionOpen ? 'down' : 'right'} size={11} />
              <span>Workspace</span>
            </button>
            {/* Creation is a two-word form on Overview, not a dialog here: the
                button goes where the form is, so the new card is in view when
                it opens. */}
            <span className={s.railHeadActions}>
              <span className={s.railCount}>{workspaces.length}</span>
              <IconButton
                /* Not "New workspace": the Overview card already carries that
                   name, and two controls with one name cannot be told apart. */
                label="Create workspace"
                className={s.railAdd}
                onClick={() => navigate(`${routes.overview()}?new=1`)}
              >
                <IconPlus size={13} />
              </IconButton>
            </span>
          </div>
        )}

        {sectionOpen ? workspaces.map((ws) => {
          const expanded = isOpen(ws.id);
          const pending = needsYou(ws);
          return (
            <div key={ws.id} className={s.wsBlock}>
              <button
                type="button"
                className={[s.wsRow, ws.id === activeWs ? s.wsActive : ''].join(' ')}
                data-ws-row={ws.id}
                data-rail-item={routes.files(ws.id)}
                onClick={() => {
                  if (ws.id === activeWs) {
                    setOpen((v) => (v.includes(ws.id) ? v.filter((x) => x !== ws.id) : [...v, ws.id]));
                    return;
                  }
                  // A workspace row that was already expanded still has to
                  // switch scope; collapsing it instead was the old bug.
                  setOpen((v) => (v.includes(ws.id) ? v : [...v, ws.id]));
                  navigate(switchWorkspace(pathname, ws.id));
                }}
                aria-expanded={expanded}
                aria-label={`${ws.name}, ${ws.scope === 'org' ? 'organisation workspace' : 'personal workspace'}${pending > 0 ? `, ${pending} need you` : ''}`}
                title={ws.name}
              >
                {railCollapsed ? null : (
                  <span className={s.wsChevron} data-open={expanded || undefined}>
                    <IconChevron dir="right" size={12} />
                  </span>
                )}
                {railCollapsed ? (
                  <span className={s.wsInitial}>{ws.name.slice(0, 1)}</span>
                ) : (
                  <>
                    <span className={s.wsName}>{ws.name}</span>
                    {pending > 0 ? <span className={s.wsPending} title={`${pending} need you`} /> : null}
                  </>
                )}
              </button>

              {expanded && !railCollapsed ? (
                <div className={s.rooms}>
                  <RailItem
                    label="Projects"
                    path={routes.projects(ws.id)}
                    icon={<IconCard />}
                    active={pathname.startsWith(routes.projects(ws.id))}
                    collapsed={false}
                  />
                  <RailItem
                    label="Files"
                    path={routes.files(ws.id)}
                    icon={<IconFiles />}
                    active={pathname.startsWith(routes.files(ws.id))}
                    collapsed={false}
                  />
                  <RailItem
                    label="Whiteboard"
                    path={routes.boards(ws.id)}
                    icon={<IconBoards />}
                    active={pathname.startsWith(routes.boards(ws.id))}
                    collapsed={false}
                  />
                  <RailItem
                    label="Processes"
                    path={routes.processes(ws.id)}
                    icon={<IconProcesses />}
                    active={pathname.startsWith(routes.processes(ws.id))}
                    collapsed={false}
                    trailing={pending > 0 ? <span className={s.railDot} title={`${pending} need you`} /> : undefined}
                  />
                </div>
              ) : null}
            </div>
          );
        }) : null}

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
