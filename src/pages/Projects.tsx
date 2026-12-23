import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { PlainLayout } from '../shell/layouts';
import { Button, EmptyState, SectionLabel } from '../components/ui';
import { IconLink, IconPlus, IconTrash } from '../components/icons';
import { relativeTime } from '../lib/relative';
import { createProjectsClient, type ProjectsClient } from '../services/projects/client';
import {
  CONNECTION_KINDS,
  type ConnectionHealth,
  type ConnectionKind,
  type CollaborationSessionDto,
  type HandoffDto,
  type ProjectCandidateDto,
  type ProjectConnectionDto,
  type ProjectDto,
  type ProjectMemberDto,
} from '../lib/projects';
import { coworkersView } from '../state/coworkers';
import { displayNameOf, useUser } from '../state/user';
import { runGenerationLoop } from '../services/generation/loop';
import { runCollaborationSession } from '../services/collaboration/session';
import s from './projects.module.css';

const HEALTH_LABEL: Record<ConnectionHealth, string> = {
  ok: 'Healthy',
  broken: 'Broken path',
  unknown: 'Unverified',
};

const KIND_LABEL: Record<ConnectionKind, string> = {
  'local-folder': 'Local folder',
  'github-repo': 'GitHub',
  file: 'File',
  note: 'Note',
  artifact: 'Artifact',
  'gsc-context': 'Context',
};

export function ProjectsPage() {
  const { wsId = '' } = useParams();
  const navigate = useNavigate();
  const [client] = useState<ProjectsClient>(() => createProjectsClient());
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [notice, setNotice] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [openId, setOpenId] = useState('');
  const [connections, setConnections] = useState<ProjectConnectionDto[]>([]);

  const refresh = useCallback(async () => {
    const body = await client.list(wsId);
    if (!body.ok) {
      setNotice(body.kind === 'not_configured' ? 'Projects service is not configured in this build.' : body.message);
      return;
    }
    setNotice('');
    setProjects(body.items);
  }, [client, wsId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (openId === '') {
      setConnections([]);
      return;
    }
    void client.listConnections(openId).then((body) => {
      if (body.ok && 'items' in body) setConnections(body.items);
    });
  }, [client, openId, projects]);

  const visible = useMemo(
    () => projects.filter((p) => (showArchived ? p.state === 'archived' : p.state === 'active')),
    [projects, showArchived],
  );

  const submit = async () => {
    const trimmed = name.trim();
    if (trimmed === '') return;
    const body = await client.create({ workspaceId: wsId, name: trimmed, summary: summary.trim() });
    if (!body.ok) {
      setNotice(body.message);
      return;
    }
    setName('');
    setSummary('');
    setAdding(false);
    await refresh();
  };

  const archive = async (project: ProjectDto) => {
    await client.patch(project.id, { state: project.state === 'archived' ? 'active' : 'archived' });
    await refresh();
  };

  const remove = async (project: ProjectDto) => {
    await client.remove(project.id);
    if (openId === project.id) setOpenId('');
    await refresh();
  };

  const addConnection = async (kind: ConnectionKind, locator: string) => {
    const trimmed = locator.trim();
    if (trimmed === '') return;
    const body = await client.createConnection(openId, { kind, locator: trimmed });
    if (!body.ok) setNotice(body.message);
    const list = await client.listConnections(openId);
    if (list.ok && 'items' in list) setConnections(list.items);
  };

  return (
    <PlainLayout wide>
      <div className={s.page} data-projects-page>
        <header className={s.head}>
          <div>
            <h1 className={s.title}>Projects</h1>
            <p className={s.sub}>Group connected repositories, folders, and collaborators under one project.</p>
          </div>
          <div className={s.headActions}>
            <div className={s.filters} role="tablist" aria-label="Project status">
              <button
                type="button"
                role="tab"
                aria-selected={!showArchived}
                className={showArchived ? s.filter : s.filterOn}
                onClick={() => setShowArchived(false)}
              >
                Active
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showArchived}
                className={showArchived ? s.filterOn : s.filter}
                onClick={() => setShowArchived(true)}
              >
                Archived
              </button>
            </div>
            <Button size="sm" variant="primary" icon={<IconPlus size={12} />} onClick={() => setAdding((v) => !v)} data-add-project>
              New project
            </Button>
          </div>
        </header>

        {notice === '' ? null : <p className={s.notice} data-projects-notice>{notice}</p>}

        {adding ? (
          <div className={s.form}>
            <input
              className={s.input}
              placeholder="Project name"
              aria-label="Project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-project-name
            />
            <input
              className={s.input}
              placeholder="Short summary (optional)"
              aria-label="Summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              data-project-summary
            />
            <Button size="sm" variant="primary" onClick={submit} data-project-create>
              Create
            </Button>
          </div>
        ) : null}

        {visible.length === 0 ? (
          <EmptyState
            title={showArchived ? 'No archived projects' : 'Group your work into projects'}
            hint={showArchived ? 'Archived projects stay here until restored.' : 'Create a project to connect local folders, repositories, and collaborators.'}
          />
        ) : (
          <ul className={s.cards} data-project-cards>
            {visible.map((project) => (
              <li key={project.id} className={s.card} data-project-card={project.id}>
                <button
                  type="button"
                  className={s.cardMain}
                  onClick={() => setOpenId((id) => (id === project.id ? '' : project.id))}
                  aria-expanded={openId === project.id}
                >
                  <span className={s.cardName}>{project.name}</span>
                  <span className={s.cardSummary}>{project.summary || 'No summary yet'}</span>
                  <span className={s.cardMeta}>Updated {relativeTime(Date.parse(project.updatedAt))}</span>
                </button>
                <div className={s.cardActions}>
                  <Button size="sm" variant="primary" onClick={() => navigate(routes.projectDetail(wsId, project.id))} data-project-open>
                    Open
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => archive(project)} data-project-archive>
                    {project.state === 'archived' ? 'Restore' : 'Archive'}
                  </Button>
                  <button
                    type="button"
                    className={s.iconAction}
                    aria-label="Delete project"
                    title="Delete project"
                    onClick={() => remove(project)}
                    data-project-delete
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
                {openId === project.id ? (
                  <>
                    <ConnectionDrawer
                      connections={connections}
                      onAdd={addConnection}
                      onCheck={async (connectionId) => {
                        await client.checkConnection(project.id, connectionId);
                        const list = await client.listConnections(project.id);
                        if (list.ok && 'items' in list) setConnections(list.items);
                      }}
                      onRemove={async (connectionId) => {
                        await client.removeConnection(project.id, connectionId);
                        const list = await client.listConnections(project.id);
                        if (list.ok && 'items' in list) setConnections(list.items);
                      }}
                    />
                    <ParticipationPanel projectId={project.id} />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </PlainLayout>
  );
}

export function ConnectionDrawer({
  connections,
  onAdd,
  onCheck,
  onRemove,
}: {
  connections: ProjectConnectionDto[];
  onAdd: (kind: ConnectionKind, locator: string) => Promise<void>;
  onCheck: (connectionId: string) => Promise<void>;
  onRemove: (connectionId: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<ConnectionKind>('local-folder');
  const [locator, setLocator] = useState('');

  return (
    <div className={s.drawer} data-connection-drawer>
      <SectionLabel>Connections</SectionLabel>
      {connections.length === 0 ? (
        <p className={s.drawerEmpty}>No connections yet.</p>
      ) : (
        <ul className={s.connections}>
          {connections.map((connection) => (
            <li key={connection.id} className={s.connection} data-connection={connection.id}>
              <IconLink size={12} />
              <span className={s.connectionKind}>{KIND_LABEL[connection.kind]}</span>
              <span className={s.connectionLocator} title={connection.locator}>
                {connection.locator}
              </span>
              <span className={s[`health-${connection.health}`]}>{HEALTH_LABEL[connection.health]}</span>
              <Button size="sm" variant="ghost" onClick={() => onCheck(connection.id)}>
                Check
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onRemove(connection.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className={s.addLine}>
        <select
          className={s.select}
          aria-label="Connection kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as ConnectionKind)}
        >
          {CONNECTION_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
          <option value="cloudflare" disabled>
            Cloudflare — connector unavailable
          </option>
        </select>
        <input
          className={s.input}
          placeholder={kind === 'local-folder' ? 'Absolute folder path' : 'owner/repo'}
          aria-label="Resource locator"
          value={locator}
          onChange={(e) => setLocator(e.target.value)}
          data-connection-locator
        />
        <Button size="sm" onClick={() => onAdd(kind, locator)} data-connection-add>
          Connect
        </Button>
      </div>
    </div>
  );
}

function ParticipationPanel({ projectId }: { projectId: string }) {
  const [client] = useState<ProjectsClient>(() => createProjectsClient());
  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [candidates, setCandidates] = useState<ProjectCandidateDto[]>([]);
  const [actorId, setActorId] = useState('');
  const [role, setRole] = useState('');
  const [genTask, setGenTask] = useState('');
  const [genRubric, setGenRubric] = useState('');
  const [genBusy, setGenBusy] = useState(false);
  const [genNotice, setGenNotice] = useState('');
  const [handoffs, setHandoffs] = useState<HandoffDto[]>([]);
  const [handFrom, setHandFrom] = useState('');
  const [handTo, setHandTo] = useState('');
  const [handTask, setHandTask] = useState('');
  const [sessions, setSessions] = useState<CollaborationSessionDto[]>([]);
  const [sessTask, setSessTask] = useState('');
  const [sessBusy, setSessBusy] = useState(false);
  const [sessNotice, setSessNotice] = useState('');
  const user = useUser();
  const coworkers = useMemo(() => coworkersView(), []);

  const refresh = useCallback(async () => {
    const memberBody = await client.listMembers(projectId);
    if (memberBody.ok && 'items' in memberBody) setMembers(memberBody.items);
    const candidateBody = await client.listCandidates(projectId);
    if (candidateBody.ok && 'items' in candidateBody) setCandidates(candidateBody.items);
    const handoffBody = await client.listHandoffs(projectId);
    if (handoffBody.ok && 'items' in handoffBody) setHandoffs(handoffBody.items);
    const sessionBody = await client.listSessions(projectId);
    if (sessionBody.ok && 'items' in sessionBody) setSessions(sessionBody.items);
  }, [client, projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const dispatch = async () => {
    const chosen = actorId || coworkers[0]?.id;
    if (!chosen) return;
    await client.upsertMember(projectId, chosen, { role, actorKind: 'coworker' });
    setActorId('');
    setRole('');
    await refresh();
  };

  return (
    <div className={s.drawer} data-participation-panel>
      <SectionLabel>Participants</SectionLabel>
      {members.length === 0 ? (
        <p className={s.drawerEmpty}>No coworkers assigned yet.</p>
      ) : (
        <ul className={s.connections}>
          {members.map((member) => (
            <li key={member.actorId} className={s.connection} data-member={member.actorId}>
              <span className={s.connectionKind}>{member.actorId}</span>
              <span className={s.connectionLocator}>{member.role}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await client.removeMember(projectId, member.actorId);
                  await refresh();
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className={s.addLine}>
        <select
          className={s.select}
          aria-label="Assign coworker"
          value={actorId || coworkers[0]?.id || ''}
          onChange={(e) => setActorId(e.target.value)}
          data-member-actor
        >
          {coworkers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          className={s.input}
          placeholder="Role (optional)"
          aria-label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        />
        <Button size="sm" onClick={dispatch} data-member-add>
          Assign
        </Button>
      </div>

      <SectionLabel>Outputs</SectionLabel>
      <div className={s.addLine}>
        <input
          className={s.input}
          placeholder="Task (one line)"
          aria-label="Generation task"
          value={genTask}
          onChange={(e) => setGenTask(e.target.value)}
          data-gen-task
        />
        <input
          className={s.input}
          placeholder="Rubric items"
          aria-label="Rubric"
          value={genRubric}
          onChange={(e) => setGenRubric(e.target.value)}
          data-gen-rubric
        />
        <Button
          size="sm"
          disabled={genBusy || genTask.trim() === ''}
          data-gen-run
          onClick={async () => {
            const chosen = coworkers.find((c) => c.id === actorId) ?? coworkers[0];
            if (!chosen) return;
            setGenBusy(true);
            setGenNotice('Generating… round 1');
            const result = await runGenerationLoop({
              coworkerId: chosen.id,
              coworkerName: chosen.name,
              projectId,
              task: genTask.trim(),
              rubric: genRubric
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
            });
            setGenBusy(false);
            setGenNotice(
              result.rounds.length === 0
                ? 'Generation did not finish — check AI configuration.'
                : result.capped
                  ? `Reached round cap (${result.rounds.length} rounds) — candidate awaiting review.`
                  : `Passed in ${result.rounds.length} round(s) — candidate awaiting review.`,
            );
            await refresh();
          }}
        >
          {genBusy ? 'Generating…' : 'Generate'}
        </Button>
      </div>
      {genNotice === '' ? null : (
        <p className={s.drawerEmpty} data-gen-notice>
          {genNotice}
        </p>
      )}
      {candidates.length === 0 ? (
        <p className={s.drawerEmpty}>No outputs yet.</p>
      ) : (
        <ul className={s.connections}>
          {candidates.map((candidate) => (
            <li key={candidate.id} className={s.connection} data-candidate={candidate.id}>
              <span className={s.connectionLocator}>{candidate.title}</span>
              <span className={s.connectionKind}>
                Proposed by {candidate.proposedByName}
                {candidate.status === 'accepted'
                  ? ` · confirmed by ${displayNameOf(user, candidate.confirmedBy ?? '')}`
                  : candidate.status === 'rejected'
                    ? ' · rejected'
                    : ' · pending review'}
              </span>
              {candidate.status === 'proposed' ? (
                <>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await client.setCandidateStatus(projectId, candidate.id, true);
                      await refresh();
                    }}
                    data-candidate-confirm
                  >
                    Confirm
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await client.setCandidateStatus(projectId, candidate.id, false);
                      await refresh();
                    }}
                  >
                    Reject
                  </Button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <SectionLabel>Handoffs</SectionLabel>
      {handoffs.length === 0 ? (
        <p className={s.drawerEmpty}>No handoffs yet.</p>
      ) : (
        <ul className={s.connections}>
          {handoffs.map((handoff) => (
            <li key={handoff.id} className={s.connection} data-handoff={handoff.id}>
              <span className={s.connectionLocator}>
                {handoff.fromName} → {handoff.toName}: {handoff.task}
              </span>
              <span className={handoff.status === 'needs_human' ? s['health-broken'] : s.connectionKind}>
                {handoff.status === 'needs_human' ? `Needs you · ${handoff.stuckNote}` : 'In progress'}
              </span>
              {handoff.status === 'needs_human' ? (
                <Button
                  size="sm"
                  onClick={async () => {
                    await client.resumeHandoff(projectId, handoff.id);
                    await refresh();
                  }}
                  data-handoff-resume
                >
                  Resume
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await client.setHandoffStuck(projectId, handoff.id);
                    await refresh();
                  }}
                  data-handoff-stuck
                >
                  Mark stuck
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className={s.addLine}>
        <select
          className={s.select}
          aria-label="From coworker"
          value={handFrom || coworkers[0]?.id || ''}
          onChange={(e) => setHandFrom(e.target.value)}
        >
          {coworkers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={s.select}
          aria-label="To coworker"
          value={handTo || coworkers[1]?.id || ''}
          onChange={(e) => setHandTo(e.target.value)}
        >
          {coworkers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          className={s.input}
          placeholder="Handoff task (one line)"
          aria-label="Handoff task"
          value={handTask}
          onChange={(e) => setHandTask(e.target.value)}
          data-handoff-task
        />
        <Button
          size="sm"
          data-handoff-add
          onClick={async () => {
            const from = coworkers.find((c) => c.id === handFrom) ?? coworkers[0];
            const to = coworkers.find((c) => c.id === handTo) ?? coworkers[1];
            if (!from || !to || from.id === to.id || handTask.trim() === '') return;
            await client.createHandoff(projectId, {
              fromCoworkerId: from.id,
              fromName: from.name,
              toCoworkerId: to.id,
              toName: to.name,
              task: handTask.trim(),
            });
            setHandTask('');
            await refresh();
          }}
        >
          Handoff
        </Button>
      </div>

      <SectionLabel>Collaborations</SectionLabel>
      {sessions.length === 0 ? (
        <p className={s.drawerEmpty}>No collaboration sessions yet.</p>
      ) : (
        <ul className={s.connections}>
          {sessions.map((sess) => (
            <li key={sess.id} className={s.connection} data-session={sess.id}>
              <span className={s.connectionLocator}>
                {sess.participants.a.name}
                {sess.participants.b ? ` × ${sess.participants.b.name}` : ''} · {sess.summary || 'Session'}
              </span>
              <span className={sess.state === 'needs_human' ? s['health-broken'] : s.connectionKind}>
                {sess.state === 'needs_human' ? 'Needs you' : `${sess.state} · step ${sess.currentStep}`}
              </span>
              {sess.state === 'needs_human' ? (
                <>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await client.transitionSession(projectId, sess.id, { verb: 'approve' });
                      await refresh();
                    }}
                    data-session-approve
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await client.transitionSession(projectId, sess.id, { verb: 'reject' });
                      await refresh();
                    }}
                  >
                    Reject
                  </Button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {sessNotice === '' ? null : (
        <p className={s.drawerEmpty} data-sess-notice>
          {sessNotice}
        </p>
      )}
      <div className={s.addLine}>
        <input
          className={s.input}
          placeholder="Collaboration task (one line)"
          aria-label="Collaboration task"
          value={sessTask}
          onChange={(e) => setSessTask(e.target.value)}
          data-sess-task
        />
        <Button
          size="sm"
          disabled={sessBusy || sessTask.trim() === ''}
          data-sess-run
          onClick={async () => {
            const a = coworkers.find((c) => c.id === handFrom) ?? coworkers[0];
            const b = coworkers.find((c) => c.id === handTo) ?? coworkers[1] ?? coworkers[0];
            if (!a || !b || a.id === b.id) {
              setSessNotice('Collaboration requires two different coworkers.');
              return;
            }
            setSessBusy(true);
            setSessNotice('Running collaboration…');
            const created = await client.createSession(projectId, {
              participants: {
                a: { coworkerId: a.id, name: a.name },
                b: { coworkerId: b.id, name: b.name },
              },
              summary: sessTask.trim().slice(0, 60),
            });
            if (!created.ok) {
              setSessBusy(false);
              setSessNotice('Could not start session — check participant availability.');
              return;
            }
            const result = await runCollaborationSession({
              projectId,
              sessionId: created.item.id,
              task: sessTask.trim(),
              rubric: ['Output cites sources', 'One-sentence conclusion'],
            });
            setSessBusy(false);
            setSessNotice(
              result.state === 'completed'
                ? `Completed in ${result.usedSteps} steps — signed output saved.`
                : `${result.stoppedReason ?? 'Paused'} — click Approve in the session row to continue.`,
            );
            setSessTask('');
            await refresh();
          }}
        >
          {sessBusy ? 'Running…' : 'Start session'}
        </Button>
      </div>
    </div>
  );
}
