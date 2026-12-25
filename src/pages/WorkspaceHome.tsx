import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  deskItems,
  getWorkspace,
  lastTouched,
  plural,
  primaryRun,
  waitingHere,
  workspaceEvents,
  type DeskItem,
} from '../data/selectors';
import type { Process } from '../data/types';
import type { ProjectDto } from '../lib/projects';
import { routes } from '../lib/routes';
import { createProjectsClient } from '../services/projects/client';
import { addContextSource, newConversation, openConversation, setDock, useChat } from '../state/chat';
import { coworkersView, useCoworkers } from '../state/coworkers';
import { useNotes } from '../state/notes';
import { useWorkspaces, workspaceAccentOf } from '../state/workspaces';
import { ArtifactCover, type CoverKind } from '../components/ArtifactCover';
import { CoworkerAvatar } from '../components/CoworkerAvatar';
import { Button, Chip, EmptyState, SectionLabel, StatusDot } from '../components/ui';
import {
  IconArrow,
  IconBoards,
  IconCard,
  IconChat,
  IconFiles,
  IconPlus,
  IconProcesses,
} from '../components/icons';
import { WorkspaceLayout } from '../shell/layouts';
import { WorkspaceSettingsDrawer } from './workspaces/WorkspaceSettingsDrawer';
import s from './workspaceHome.module.css';

function coverOf(item: DeskItem): CoverKind {
  if (item.kind === 'board') return 'board';
  if (item.kind === 'note') return 'note';
  return item.fileKind ?? 'txt';
}

function itemRoute(item: DeskItem, wsId: string): string {
  if (item.kind === 'file') return routes.file(wsId, item.id);
  if (item.kind === 'board') return routes.board(wsId, item.id);
  return routes.note(item.id);
}

function itemLabel(item: DeskItem): string {
  if (item.kind === 'board') return 'Board';
  if (item.kind === 'note') return 'Note';
  return 'File';
}

function question(run: Process): string {
  const state = [...run.events].reverse().find((e) => e.kind === 'state');
  const text = (state ?? run.events[run.events.length - 1])?.text ?? '';
  return text.split(' · ')[1] ?? text ?? 'asked a question';
}

/**
 * Workspace Studio Home (`/w/:wsId`).
 *
 * Brings together everything that actually lives inside a Workspace:
 * 1. Workspace Identity Hero (Monogram + Name + Purpose + Quick Actions + Settings Drawer)
 * 2. Spatial Room Doorways (Projects · Files · Whiteboard · Processes)
 * 3. Conditional Live / Waiting Run strip (hidden when idle — no dead WAM box)
 * 4. Projects + Enrolled Coworkers band
 * 5. Recent Threads, On the Desk materials, and compact Changed ledger
 */
export function WorkspaceHomePage() {
  const { wsId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  useWorkspaces();
  useNotes();
  useCoworkers();
  const chat = useChat();

  const ws = getWorkspace(wsId);
  const [settingsOpen, setSettingsOpen] = useState(searchParams.get('settings') === '1');
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);

  useEffect(() => {
    if (searchParams.get('settings') === '1') {
      setSettingsOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!wsId) return;
    let alive = true;
    setProjectsLoaded(false);
    const client = createProjectsClient();
    void client
      .list(wsId)
      .then((body) => {
        if (!alive) return;
        if (body.ok && 'items' in body) {
          setProjects(body.items.filter((p) => p.state !== 'deleted'));
        } else {
          setProjects([]);
        }
        setProjectsLoaded(true);
      })
      .catch(() => {
        if (alive) {
          setProjects([]);
          setProjectsLoaded(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [wsId]);

  const enrolledCoworkers = useMemo(
    () => coworkersView().filter((cw) => cw.memberships.some((m) => m.wsId === wsId)),
    [wsId],
  );

  const wsThreads = useMemo(() => {
    if (!ws) return [];
    return chat.conversations
      .filter(
        (c) =>
          !c.archivedAt &&
          c.context.some(
            (ctx) =>
              ctx.kind === 'workspace' &&
              (ctx.sourceId === ws.id || ctx.id === ws.id || ctx.name.toLowerCase() === ws.name.toLowerCase()),
          ),
      )
      .slice(0, 4);
  }, [chat.conversations, ws]);

  if (!ws) {
    return (
      <EmptyState
        title="Workspace not found"
        hint="It may have been deleted. Pick another workspace from the sidebar or Overview."
        action={
          <Button size="sm" onClick={() => navigate(routes.overview())}>
            Back to Overview
          </Button>
        }
      />
    );
  }

  const accent = workspaceAccentOf(ws);
  const desk = deskItems(wsId, 6);
  const events = workspaceEvents(wsId, 6);
  const primary = primaryRun(wsId);
  const isLiveOrWaiting = primary && (primary.why === 'running' || primary.why === 'needs_input');
  const waiting = waitingHere(wsId).filter((run) => run.id !== primary?.run.id);
  const touched = lastTouched(wsId);
  const pendingCount = waitingHere(wsId).length;

  const startWorkspaceThread = () => {
    const created = newConversation();
    addContextSource(created.id, {
      sourceId: ws.id,
      kind: 'workspace',
      name: ws.name,
      detail: `${ws.scope === 'org' ? 'shared' : 'personal'} workspace`,
    });
    openConversation(created.id);
    setDock(true);
  };

  const closeSettings = () => {
    setSettingsOpen(false);
    if (searchParams.get('settings') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('settings');
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <WorkspaceLayout wsId={wsId}>
      <div className={s.page} data-workspace-studio={ws.id}>
        {/* 1. Workspace Identity Hero */}
        <header className={s.hero}>
          <div className={s.heroLeft}>
            <span
              className={s.monogram}
              style={{ '--ws-hue': `var(--cover-${accent})` } as CSSProperties}
              aria-hidden
            >
              {ws.name.slice(0, 1).toUpperCase()}
            </span>
            <div className={s.heroInfo}>
              <div className={s.heroTitleRow}>
                <h1 className={s.heroTitle}>{ws.name}</h1>
                <span className={s.scopePill}>
                  {ws.scope === 'org' ? `Shared · ${ws.members} members` : 'Personal'}
                </span>
              </div>
              {ws.description ? <p className={s.heroDesc}>{ws.description}</p> : null}
              <span className={s.heroMeta}>
                {plural(projects.length, 'project')} · {plural(ws.counts.files, 'file')} ·{' '}
                {plural(enrolledCoworkers.length, 'coworker')}
                {touched ? ` · touched ${touched}` : ''}
              </span>
            </div>
          </div>

          <div className={s.heroActions}>
            <Button size="sm" variant="primary" onClick={startWorkspaceThread} data-ws-new-thread>
              <IconChat size={12} />
              New Thread
            </Button>
            <Button size="sm" onClick={() => navigate(routes.projects(wsId))}>
              <IconPlus size={12} />
              Project
            </Button>
            <Button size="sm" onClick={() => setSettingsOpen(true)} data-ws-settings-btn>
              Settings
            </Button>
          </div>
        </header>

        {/* 2. Spatial Room Doorways */}
        <section className={s.doors} aria-label="Workspace rooms">
          <Link to={routes.projects(wsId)} className={s.doorCard}>
            <span className={s.doorIcon}><IconCard size={15} /></span>
            <span className={s.doorTitle}>Projects</span>
            <span className={s.doorCount}>
              {projectsLoaded ? plural(projects.length, 'project') : 'Open room'}
            </span>
          </Link>
          <Link to={routes.files(wsId)} className={s.doorCard}>
            <span className={s.doorIcon}><IconFiles size={15} /></span>
            <span className={s.doorTitle}>Files</span>
            <span className={s.doorCount}>{plural(ws.counts.files, 'file')}</span>
          </Link>
          <Link to={routes.boards(wsId)} className={s.doorCard}>
            <span className={s.doorIcon}><IconBoards size={15} /></span>
            <span className={s.doorTitle}>Whiteboard</span>
            <span className={s.doorCount}>{plural(ws.counts.boards, 'board')}</span>
          </Link>
          <Link to={routes.processes(wsId)} className={s.doorCard}>
            <span className={s.doorHeadRow}>
              <span className={s.doorIcon}><IconProcesses size={15} /></span>
              {pendingCount > 0 ? (
                <Chip tone="warn">
                  <StatusDot tone="warn" /> {pendingCount} needs you
                </Chip>
              ) : null}
            </span>
            <span className={s.doorTitle}>Processes</span>
            <span className={s.doorCount}>{plural(ws.counts.processes, 'run')}</span>
          </Link>
        </section>

        {/* 3. Conditional Live / Waiting Run Banner (only shown when actually live/waiting) */}
        {isLiveOrWaiting && primary ? (
          <section className={s.liveStrip} data-home-run={primary.run.id} aria-label="Active run">
            <div className={s.liveHead}>
              <span className={s.state} data-state={primary.why === 'running' ? 'live' : 'needs_input'}>
                <StatusDot
                  tone={primary.why === 'running' ? 'live' : 'warn'}
                  pulse={primary.why === 'running'}
                />
                {primary.why === 'running' ? 'Running' : 'Needs your input'}
              </span>
              <span className={s.runName}>{primary.run.name}</span>
              <span className={s.runElapsed}>{primary.run.activity}</span>
              <Link className={s.openRun} to={routes.run(wsId, primary.run.id)}>
                {primary.why === 'needs_input' ? 'Answer' : 'Inspect run'}
                <IconArrow size={12} />
              </Link>
            </div>
            {primary.why === 'needs_input' ? (
              <p className={s.liveQuestion}>{question(primary.run)}</p>
            ) : (
              <p className={s.liveLastEvent}>
                {primary.run.events[primary.run.events.length - 1]?.text ?? 'Executing in background…'}
              </p>
            )}
          </section>
        ) : null}

        {/* 4. Projects + Enrolled Coworkers Band */}
        <div className={s.twoCol}>
          <section className={s.panel} aria-label="Projects">
            <SectionLabel
              aside={
                <Link to={routes.projects(wsId)} className={s.sectionLink}>
                  All projects ↗
                </Link>
              }
            >
              Projects
            </SectionLabel>
            {projects.length > 0 ? (
              <ul className={s.compactList}>
                {projects.slice(0, 4).map((p) => (
                  <li key={p.id}>
                    <Link to={routes.projectDetail(wsId, p.id)} className={s.compactRow}>
                      <span className={s.compactMain}>
                        <span className={s.compactTitle}>{p.name}</span>
                        {p.summary ? <span className={s.compactSub}>{p.summary}</span> : null}
                      </span>
                      <span className={s.compactMeta}>{p.state}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className={s.quietBox}>
                <p className={s.quietCopy}>
                  No active projects here yet. Projects group shared Threads, files, and Coworkers under one scope.
                </p>
                <Button size="sm" onClick={() => navigate(routes.projects(wsId))}>
                  Open Projects
                </Button>
              </div>
            )}
          </section>

          <section className={s.panel} aria-label="Enrolled Coworkers">
            <SectionLabel
              aside={
                <button type="button" className={s.sectionLink} onClick={() => setSettingsOpen(true)}>
                  Manage roster
                </button>
              }
            >
              Enrolled Coworkers
            </SectionLabel>
            {enrolledCoworkers.length > 0 ? (
              <ul className={s.compactList}>
                {enrolledCoworkers.map((cw) => {
                  const role = cw.memberships.find((m) => m.wsId === wsId)?.role ?? 'member';
                  return (
                    <li key={cw.id}>
                      <Link to={routes.coworker(cw.id)} className={s.compactRow}>
                        <CoworkerAvatar id={cw.id} size={32} />
                        <span className={s.compactMain}>
                          <span className={s.compactTitle}>{cw.name}</span>
                          <span className={s.compactSub}>{role}</span>
                        </span>
                        <span className={s.compactMeta} data-status={cw.status}>
                          {cw.status}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className={s.quietBox}>
                <p className={s.quietCopy}>No coworkers are employed in {ws.name} yet.</p>
                <Button size="sm" onClick={() => setSettingsOpen(true)}>
                  Enroll a Coworker
                </Button>
              </div>
            )}
          </section>
        </div>

        {/* 5. On the Desk (Materials Grid) */}
        <section className={s.block} aria-label="On the desk">
          <SectionLabel
            aside={
              <Link to={routes.files(wsId)} className={s.sectionLink}>
                All materials ({ws.counts.files + ws.counts.boards + ws.counts.notes}) ↗
              </Link>
            }
          >
            On the desk
          </SectionLabel>

          {desk.length === 0 ? (
            <div className={s.quietBox}>
              <p className={s.quietCopy}>
                This workspace has no materials yet. Upload files in Files or create a Note.
              </p>
            </div>
          ) : (
            <ul className={s.desk}>
              {desk.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <Link className={s.deskCard} to={itemRoute(item, wsId)}>
                    <ArtifactCover kind={coverOf(item)} size="md" />
                    <span className={s.deskName}>{item.label}</span>
                    <span className={s.deskMeta}>
                      {itemLabel(item)} · {item.when}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 6. Recent Threads + Activity Ledger */}
        <div className={s.twoCol} style={{ marginTop: 32 }}>
          <section className={s.panel} aria-label="Workspace Threads">
            <SectionLabel aside={String(wsThreads.length)}>Workspace Threads</SectionLabel>
            {wsThreads.length > 0 ? (
              <ul className={s.compactList}>
                {wsThreads.map((t) => (
                  <li key={t.id}>
                    <Link to={routes.chatConversation(t.id)} className={s.compactRow}>
                      <span className={s.compactMain}>
                        <span className={s.compactTitle}>{t.title}</span>
                        <span className={s.compactSub}>
                          {t.messages.length} message{t.messages.length === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span className={s.compactMeta}>Open ↗</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className={s.quietBox}>
                <p className={s.quietCopy}>
                  Start a Thread bound to {ws.name} to keep decisions scoped to this workspace.
                </p>
                <Button size="sm" onClick={startWorkspaceThread}>
                  Start Thread
                </Button>
              </div>
            )}
          </section>

          <section className={s.panel} aria-label="Recent changes">
            <SectionLabel aside={String(events.length)}>Recent changes</SectionLabel>
            {events.length === 0 ? (
              <div className={s.quietBox}>
                <p className={s.quietCopy}>No recent changes recorded in this workspace.</p>
              </div>
            ) : (
              <ul className={s.ledger}>
                {events.map((event) => (
                  <li key={event.key}>
                    <Link className={s.ledgerRow} to={event.route} data-event-kind={event.kind}>
                      <span className={s.ledgerWhen}>{event.when}</span>
                      <span className={s.ledgerMark} data-kind={event.kind} aria-hidden />
                      <span className={s.ledgerLabel}>
                        <span className={s.ledgerKind}>{event.kind}</span>
                        {event.label}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Additional waiting runs (if > 1) */}
        {waiting.length > 0 ? (
          <section className={s.block} aria-label="Waiting on you">
            <SectionLabel aside={String(waiting.length)}>Also waiting on you</SectionLabel>
            <ul className={s.waiting}>
              {waiting.map((run) => (
                <li key={run.id}>
                  <Link className={s.waitingRow} to={routes.run(wsId, run.id)}>
                    <span className={s.waitingQ}>{question(run)}</span>
                    <span className={s.waitingMeta}>
                      {run.name}
                      <Chip tone="warn">
                        {run.capabilities.includes('answer') ? 'answer' : 'review'}
                      </Chip>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <WorkspaceSettingsDrawer workspace={ws} open={settingsOpen} onClose={closeSettings} />
    </WorkspaceLayout>
  );
}
