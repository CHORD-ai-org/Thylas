import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { getWorkspace } from '../../data/selectors';
import { routes } from '../../lib/routes';
import { artifactById } from '../../state/artifacts';
import { useChat } from '../../state/chat';
import { coworkersLog } from '../../state/coworkers';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button, IconButton, SelectMenu } from '../../components/ui';
import { IconClose } from '../../components/icons';
import s from './coworkerStudio.module.css';

type LaneId = 'threads' | 'artifacts' | 'gsc' | 'boards' | 'crew';

type LaneSpec = {
  id: LaneId;
  domain: string;
  op: string;
  risk: 'L0' | 'L1' | 'L2' | 'L3';
  gate: string;
  connected: boolean;
  summary: string;
};

const LANES: readonly LaneSpec[] = [
  {
    id: 'threads',
    domain: 'Threads',
    op: 'thread.create · thread.read',
    risk: 'L1',
    gate: 'Quota · reversible',
    connected: true,
    summary: 'Threads where this colleague is bound as context or actively engaged.',
  },
  {
    id: 'artifacts',
    domain: 'Artifacts & Notes',
    op: 'artifact.pin · note.create',
    risk: 'L1',
    gate: 'Attributed · never overwrites',
    connected: true,
    summary: 'Pinned references and attributed drafts produced by this colleague.',
  },
  {
    id: 'gsc',
    domain: 'GSC Knowledge',
    op: 'gsc.query_view · gsc.propose',
    risk: 'L2',
    gate: 'MemTX proposal commit',
    connected: false,
    summary: 'Shared chunk reads and versioned proposals (connects when GSC endpoint lands).',
  },
  {
    id: 'boards',
    domain: 'Boards & Workspace',
    op: 'workspace.inspect · board.read',
    risk: 'L0',
    gate: 'Read-only scope',
    connected: false,
    summary: 'Spatial boards and workspace structure inside granted memberships.',
  },
  {
    id: 'crew',
    domain: 'Crew & Handoffs',
    op: 'task.delegate · task.handoff',
    risk: 'L1',
    gate: 'Signed envelope',
    connected: false,
    summary: 'Structured handoff packages and peer delegation envelopes.',
  },
];

export function WorkFootprintLens({
  coworker,
  onOpenConfig,
}: {
  coworker: Coworker;
  onOpenConfig: () => void;
}) {
  const chat = useChat();
  const [viewMode, setViewMode] = useState<'map' | 'stream'>('map');
  const [scopeWs, setScopeWs] = useState<string>('all');
  const [selectedLane, setSelectedLane] = useState<LaneId | null>(null);

  const pinned = coworker.pinnedArtifactIds.map((id) => artifactById(id)).filter(Boolean);
  const threads = useMemo(
    () =>
      chat.conversations.filter((conv) =>
        conv.context.some((ctx) => ctx.name.toLowerCase() === coworker.name.toLowerCase()),
      ),
    [chat.conversations, coworker.name],
  );
  const log = coworkersLog().slice(0, 12);

  const scopeOptions = [
    { value: 'all', label: 'All workspaces', detail: `${coworker.memberships.length} enrolled` },
    ...coworker.memberships.map((m) => ({
      value: m.wsId,
      label: getWorkspace(m.wsId)?.name ?? m.wsId,
      detail: m.role,
    })),
  ];

  const activeLane = LANES.find((l) => l.id === selectedLane) ?? null;

  return (
    <div className={s.stage} data-coworker-lens="footprint">
      <div className={s.stageToolbar}>
        <div className={s.stageToolGroup}>
          <span className={s.stageLabel}>Grant Scope</span>
          <SelectMenu
            size="sm"
            value={scopeWs}
            options={scopeOptions}
            onChange={setScopeWs}
            ariaLabel="Inspect component footprint by workspace"
          />
        </div>
        <div className={s.stageToolGroup}>
          <div className={s.targetToggle} role="group" aria-label="Footprint view">
            <button
              type="button"
              className={[s.targetBtn, viewMode === 'map' ? s.targetBtnOn : ''].join(' ').trim()}
              onClick={() => setViewMode('map')}
            >
              Spatial map
            </button>
            <button
              type="button"
              className={[s.targetBtn, viewMode === 'stream' ? s.targetBtnOn : ''].join(' ').trim()}
              onClick={() => setViewMode('stream')}
            >
              Audit stream
            </button>
          </div>
        </div>
      </div>

      <div className={[s.stageCanvas, activeLane && viewMode === 'map' ? s.stageCanvasWithInspector : ''].join(' ').trim()}>
        {viewMode === 'stream' ? (
          log.length === 0 ? (
            <p className={s.objEmpty}>No recorded operations or activity events yet.</p>
          ) : (
            <div className={s.auditList}>
              {log.map((item) => (
                <div key={item.id} className={s.auditRow}>
                  <span className={s.auditTime}>{new Date(item.at).toTimeString().slice(0, 5)}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          )
        ) : (
          <>
            <svg className={s.stageSvg} viewBox="0 0 1000 440" preserveAspectRatio="none" aria-hidden>
              {[58, 138, 220, 302, 382].map((y, idx) => {
                const lane = LANES[idx]!;
                const isActive = selectedLane === lane.id;
                return (
                  <path
                    key={lane.id}
                    d={`M 232 220 C 258 220, 260 ${y}, 288 ${y}`}
                    fill="none"
                    stroke={isActive ? 'var(--accent)' : lane.connected ? 'var(--line-strong)' : 'var(--line)'}
                    strokeWidth={isActive ? 2 : 1.4}
                    strokeDasharray={lane.connected ? undefined : '4 5'}
                  />
                );
              })}
            </svg>

            <div className={s.footprintGrid}>
              <div className={s.hubNode}>
                <div className={s.hubHead}>
                  <CoworkerAvatar id={coworker.id} size={40} />
                  <div>
                    <div className={s.hubName}>{coworker.name}</div>
                    <div className={s.hubSub}>
                      {scopeWs === 'all'
                        ? `${coworker.memberships.length} workspace${coworker.memberships.length === 1 ? '' : 's'}`
                        : getWorkspace(scopeWs)?.name ?? scopeWs}
                    </div>
                  </div>
                </div>
                <div className={s.grantFormula}>
                  Effective = Self ∩ Workspace ∩ Project
                  <br />
                  2 active lanes · 3 awaiting runtime
                </div>
                <Button size="sm" onClick={onOpenConfig}>
                  Inspect grants
                </Button>
              </div>

              <div className={s.laneStack}>
                {LANES.map((lane) => {
                  const isSelected = selectedLane === lane.id;
                  return (
                    <div
                      key={lane.id}
                      role="button"
                      tabIndex={0}
                      className={[
                        s.laneCard,
                        isSelected ? s.laneCardSelected : '',
                        !lane.connected ? s.laneCardMuted : '',
                      ]
                        .join(' ')
                        .trim()}
                      onClick={() => setSelectedLane(isSelected ? null : lane.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLane(isSelected ? null : lane.id);
                        }
                      }}
                    >
                      <div className={s.laneHead}>
                        <span className={s.laneDomain}>
                          <span className={[s.riskDot, s[`risk${lane.risk}`]].join(' ')} />
                          {lane.domain}
                        </span>
                        <span className={s.opBadge}>
                          {lane.op} · {lane.risk}
                        </span>
                      </div>

                      {lane.id === 'threads' ? (
                        <div className={s.laneObjects} onClick={(e) => e.stopPropagation()}>
                          {threads.length > 0 ? (
                            threads.slice(0, 4).map((t) => (
                              <Link key={t.id} to={routes.chatConversation(t.id)} className={s.objChip}>
                                <span>{t.title}</span>
                                <span className={s.chunkMeta}>{t.messages.length} msgs ↗</span>
                              </Link>
                            ))
                          ) : (
                            <span className={s.objEmpty}>
                              No threads engaged yet — use the bar above to start one.
                            </span>
                          )}
                        </div>
                      ) : lane.id === 'artifacts' ? (
                        <div className={s.laneObjects} onClick={(e) => e.stopPropagation()}>
                          {pinned.length > 0 ? (
                            pinned.map((art) => (
                              <Link
                                key={art!.id}
                                to={routes.artifact(art!.id)}
                                className={s.objChip}
                                data-pinned-artifact={art!.id}
                              >
                                <span className={s.chunkMeta}>{art!.kind}</span>
                                <span>{art!.name}</span>
                              </Link>
                            ))
                          ) : (
                            <span className={s.objEmpty}>No pinned or attributed artifacts yet.</span>
                          )}
                        </div>
                      ) : (
                        <span className={s.objEmpty}>
                          {lane.gate} · runtime connector not wired yet
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {activeLane ? (
              <aside className={[s.inspector, 'glass'].join(' ')} aria-label="Component lane inspector">
                <div className={s.inspectorHead}>
                  <span className={s.inspectorTitle}>{activeLane.domain}</span>
                  <IconButton label="Close inspector" onClick={() => setSelectedLane(null)}>
                    <IconClose size={12} />
                  </IconButton>
                </div>
                <span className={s.opBadge}>
                  {activeLane.op} · {activeLane.risk}
                </span>
                <p className={s.inspectorText}>{activeLane.summary}</p>
                <p className={s.drawerNote}>
                  Policy gate: <strong>{activeLane.gate}</strong>. Every mutation emits an append-only
                  provenance event tied to this Coworker ID and run snapshot.
                </p>
              </aside>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
