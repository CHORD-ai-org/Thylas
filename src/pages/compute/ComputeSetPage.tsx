import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { routes } from '../../lib/routes';
import {
  COMPUTE_CADENCES,
  COMPUTE_CADENCE_LABEL,
  type ComputeArchNode,
  type ComputeCadence,
  type ComputeHistoryKind,
  type ComputeSet,
  type ComputeSetInstanceState,
  type ComputeSetTab,
} from '../../lib/compute-sets';
import { formatUpdatedAgo } from '../../lib/whats-next';
import { BACKEND_CATALOG, BACKEND_TYPE_LABEL, type Backend } from '../../data/compute';
import { ask } from '../../services/ai/client';
import { useAiSelection } from '../../state/ai';
import { backendsView, instancesView, useCompute } from '../../state/compute';
import {
  addArchNode,
  appendAgentMessage,
  createSetInstance,
  forkComputeSet,
  refreshSetAgentBrief,
  removeArchNode,
  setAgentCoworker,
  setAgentDrawerOpen,
  setInstanceState,
  setRightRailExpanded,
  setSetCadence,
  setSetDefaultBackend,
  toggleBindBackend,
  updateArchNode,
  useComputeSets,
} from '../../state/computeSets';
import { coworkersView, useCoworkers } from '../../state/coworkers';
import { pushToast } from '../../state/toast';
import { ComputeBrandIcon } from '../../components/ComputeBrandIcon';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button, EmptyState, StatusDot } from '../../components/ui';
import {
  IconArrow,
  IconBranch,
  IconClose,
  IconPlus,
  IconTrash,
} from '../../components/icons';
import { ModelSwitcher } from '../../shell/ModelSwitcher';
import { ComputeTopologyCard } from './ComputeTopologyCard';
import s from './computeSets.module.css';

/* ---- Minimal precision SVG icons for the Google AI–style right rail ---- */

function RailIcon({ id }: { id: ComputeSetTab | 'agent' | 'expand' }) {
  const p = {
    width: 16,
    height: 16,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (id === 'overview') {
    return (
      <svg {...p} aria-hidden>
        <rect x="2.4" y="2.4" width="4.8" height="4.8" rx="1.2" />
        <rect x="8.8" y="2.4" width="4.8" height="4.8" rx="1.2" />
        <rect x="2.4" y="8.8" width="4.8" height="4.8" rx="1.2" />
        <rect x="8.8" y="8.8" width="4.8" height="4.8" rx="1.2" />
      </svg>
    );
  }
  if (id === 'instances') {
    return (
      <svg {...p} aria-hidden>
        <rect x="2.2" y="3" width="11.6" height="3.6" rx="1" />
        <rect x="2.2" y="9.4" width="11.6" height="3.6" rx="1" />
        <path d="M5 4.8h1M5 11.2h1" />
      </svg>
    );
  }
  if (id === 'architecture') {
    return (
      <svg {...p} aria-hidden>
        <circle cx="3.6" cy="4.2" r="1.7" />
        <circle cx="12.4" cy="4.2" r="1.7" />
        <circle cx="8" cy="12" r="1.7" />
        <path d="M5.3 4.2h5.4M4.5 5.7l2.6 4.8M11.5 5.7l-2.6 4.8" />
      </svg>
    );
  }
  if (id === 'devices') {
    return (
      <svg {...p} aria-hidden>
        <rect x="2.2" y="3.2" width="11.6" height="7.4" rx="1.4" />
        <path d="M5.4 13h5.2M8 10.6V13" />
      </svg>
    );
  }
  if (id === 'agent') {
    return (
      <svg {...p} aria-hidden>
        <path
          d="M8 1.6C8.2 5.2 10.8 7.8 14.4 8C10.8 8.2 8.2 10.8 8 14.4C7.8 10.8 5.2 8.2 1.6 8C5.2 7.8 7.8 5.2 8 1.6Z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    );
  }
  if (id === 'history') {
    return (
      <svg {...p} aria-hidden>
        <path d="M2.6 4v3.2h3.2" />
        <path d="M3 7.2a5.2 5.2 0 1 1 1.1 4" />
        <path d="M8 5.4V8l2 1.2" />
      </svg>
    );
  }
  return (
    <svg {...p} aria-hidden>
      <rect x="2.2" y="2.6" width="11.6" height="10.8" rx="1.6" />
      <path d="M9.6 2.6v10.8" />
    </svg>
  );
}

const RAIL_TABS: ReadonlyArray<{ id: ComputeSetTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'instances', label: 'Instances' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'devices', label: 'Devices' },
];

function parseTab(raw: string | undefined): ComputeSetTab {
  if (raw === 'instances' || raw === 'architecture' || raw === 'devices' || raw === 'history') {
    return raw;
  }
  return 'overview';
}

function toneForInstance(state: ComputeSetInstanceState): 'live' | 'warn' | 'ok' | 'error' | 'idle' {
  if (state === 'running') return 'live';
  if (state === 'queued' || state === 'paused') return 'warn';
  if (state === 'completed') return 'ok';
  if (state === 'failed') return 'error';
  return 'idle';
}

/* =====================================================================
   ComputeSetPage — Shell + Right Google AI Sidebar + Persistent Agent
   ===================================================================== */

export function ComputeSetPage() {
  const { setId, tab: rawTab } = useParams();
  const navigate = useNavigate();
  const activeTab = parseTab(rawTab);

  const store = useComputeSets();
  useCompute();
  useCoworkers();
  const backends = backendsView();

  const set = store.sets.find((item) => item.id === setId);
  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchName, setLaunchName] = useState('');
  const [launchBackendId, setLaunchBackendId] = useState('');
  const [launchParams, setLaunchParams] = useState('seeds=42 · default config');

  if (!set) {
    return (
      <div style={{ padding: 48 }}>
        <EmptyState
          title="Compute Set not found"
          hint="It may have been removed or forked under a different ID."
          action={
            <Link className={s.legacyLink} to={routes.compute()}>
              ← Back to Compute
            </Link>
          }
        />
      </div>
    );
  }

  const setInstances = store.instances.filter((i) => i.setId === set.id);
  const setHistory = store.history.filter((h) => h.setId === set.id);

  const goTab = (next: ComputeSetTab) => {
    navigate(next === 'overview' ? routes.computeSet(set.id) : routes.computeSetTab(set.id, next));
  };

  const handleFork = () => {
    const forked = forkComputeSet(set.id);
    if (!forked) return;
    pushToast({
      message: `Forked to MyBase as “${forked.name}”`,
      tone: 'ok',
    });
    navigate(routes.computeSetTab(forked.id, activeTab));
  };

  const openLaunch = () => {
    setLaunchName(`${set.id.replace(/^cs-/, '')}-${setInstances.length + 1}`);
    setLaunchBackendId(set.defaultBackendId || set.boundBackendIds[0] || backends[0]?.id || 'b-local');
    setLaunchOpen(true);
  };

  const submitLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const backend = backends.find((b) => b.id === launchBackendId) ?? backends[0];
    const created = createSetInstance({
      setId: set.id,
      name: launchName,
      backendId: backend?.id ?? 'b-local',
      deviceLabel: backend?.name ?? 'Local Workstation',
      paramsSummary: launchParams,
    });
    setLaunchOpen(false);
    pushToast({
      message: `Launched “${created.name}”`,
      detail: `on ${created.deviceLabel}`,
      tone: 'ok',
    });
    goTab('instances');
  };

  return (
    <div className={s.detailShell} data-compute-set-page={set.id}>
      {/* Main sub-page canvas */}
      <div className={s.detailMain}>
        <header className={s.detailTopBar}>
          <div className={s.crumbRow}>
            <Link to={routes.compute()} className={s.backLink}>
              ← Compute
            </Link>
            <span className={s.crumbSep}>/</span>
            <span className={s.originBadge}>
              <span className={s.originDot} data-origin={set.origin} aria-hidden />
              <span>
                {set.origin === 'official'
                  ? 'Official'
                  : set.origin === 'community'
                    ? 'Community'
                    : 'MyBase'}
              </span>
            </span>
            <h1 className={s.detailTitle}>{set.name}</h1>
            {set.forkedFrom ? (
              <span className={s.forkLineage}>forked from {set.forkedFrom.name}</span>
            ) : null}
          </div>

          <div className={s.topActions}>
            <Button size="sm" icon={<IconBranch size={13} />} onClick={handleFork} data-set-fork>
              {set.origin === 'custom' ? 'Duplicate' : 'Remix to MyBase'}
            </Button>
            <Button size="sm" variant="primary" icon={<IconPlus size={13} />} onClick={openLaunch}>
              New Instance
            </Button>
          </div>
        </header>

        <div className={s.detailScroll}>
          <div className={s.detailInner}>
            {activeTab === 'overview' ? (
              <SetOverviewView
                set={set}
                instances={setInstances}
                backends={backends}
                onLaunch={openLaunch}
                onGoTab={goTab}
                onFork={handleFork}
              />
            ) : activeTab === 'instances' ? (
              <SetInstancesView instances={setInstances} onLaunch={openLaunch} />
            ) : activeTab === 'architecture' ? (
              <SetArchitectureView set={set} onFork={handleFork} />
            ) : activeTab === 'devices' ? (
              <SetDevicesView set={set} backends={backends} />
            ) : (
              <SetHistoryView events={setHistory} onGoTab={goTab} />
            )}
          </div>
        </div>
      </div>

      {/* Persistent Right Agent / Coworker Drawer (keeps context across all tabs!) */}
      {store.agentDrawerOpen ? (
        <ComputeAgentDrawer
          set={set}
          activeTab={activeTab}
          coworkerId={store.agentCoworkerId}
          messages={store.agentMessages[set.id] ?? []}
          onClose={() => setAgentDrawerOpen(false)}
        />
      ) : null}

      {/* Google AI / Antigravity-style Right Vertical Sidebar */}
      <aside
        className={[s.rightRail, store.rightRailExpanded ? s.rightRailExpanded : ''].join(' ').trim()}
        aria-label="Compute Set navigation"
        data-compute-right-rail
      >
        {RAIL_TABS.map((item) => {
          const active = activeTab === item.id;
          return (
            <div key={item.id} className={s.railTooltipWrap}>
              <button
                type="button"
                className={[s.railBtn, active ? s.railBtnActive : ''].join(' ').trim()}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                data-compute-rail-tab={item.id}
                onClick={() => goTab(item.id)}
              >
                <RailIcon id={item.id} />
                {store.rightRailExpanded ? <span>{item.label}</span> : null}
              </button>
              {!store.rightRailExpanded ? <span className={s.railTooltip}>{item.label}</span> : null}
            </div>
          );
        })}

        <div className={s.railDivider} aria-hidden />

        {/* Persistent Agent / Coworker drawer toggle */}
        <div className={s.railTooltipWrap}>
          <button
            type="button"
            className={[s.railBtn, store.agentDrawerOpen ? s.railBtnAgentOn : ''].join(' ').trim()}
            aria-label="Agent drawer"
            aria-pressed={store.agentDrawerOpen}
            data-compute-agent-toggle
            onClick={() => setAgentDrawerOpen(!store.agentDrawerOpen)}
          >
            <RailIcon id="agent" />
            {store.rightRailExpanded ? <span>Agent</span> : null}
          </button>
          {!store.rightRailExpanded ? <span className={s.railTooltip}>Agent (Coworker)</span> : null}
        </div>

        {/* History tab */}
        <div className={s.railTooltipWrap}>
          <button
            type="button"
            className={[s.railBtn, activeTab === 'history' ? s.railBtnActive : ''].join(' ').trim()}
            aria-label="History"
            aria-current={activeTab === 'history' ? 'page' : undefined}
            data-compute-rail-tab="history"
            onClick={() => goTab('history')}
          >
            <RailIcon id="history" />
            {store.rightRailExpanded ? <span>History</span> : null}
          </button>
          {!store.rightRailExpanded ? <span className={s.railTooltip}>History</span> : null}
        </div>

        <div className={s.railSpacer} />

        {/* Collapse / Expand rail labels */}
        <div className={s.railTooltipWrap}>
          <button
            type="button"
            className={s.railBtn}
            aria-label={store.rightRailExpanded ? 'Collapse labels' : 'Expand labels'}
            data-compute-rail-expand
            onClick={() => setRightRailExpanded(!store.rightRailExpanded)}
          >
            <RailIcon id="expand" />
            {store.rightRailExpanded ? <span>Collapse</span> : null}
          </button>
          {!store.rightRailExpanded ? <span className={s.railTooltip}>Expand rail</span> : null}
        </div>
      </aside>

      {/* Launch New Instance Modal */}
      {launchOpen ? (
        <div
          className={s.modalBackdrop}
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLaunchOpen(false);
          }}
        >
          <form className={s.modalCard} onSubmit={submitLaunch} role="dialog" aria-label="Create new instance">
            <h2 className={s.modalTitle}>Create new instance</h2>
            <label className={s.fieldLabel}>
              Instance name
              <input
                className={s.fieldInput}
                autoFocus
                value={launchName}
                onChange={(e) => setLaunchName(e.target.value)}
              />
            </label>
            <label className={s.fieldLabel}>
              Target device / backend
              <select
                className={s.fieldSelect}
                value={launchBackendId}
                onChange={(e) => setLaunchBackendId(e.target.value)}
              >
                {backends.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({BACKEND_TYPE_LABEL[b.type]} · {b.status})
                  </option>
                ))}
              </select>
            </label>
            <label className={s.fieldLabel}>
              Parameters
              <input
                className={s.fieldInput}
                value={launchParams}
                onChange={(e) => setLaunchParams(e.target.value)}
              />
            </label>
            <div className={s.modalFoot}>
              <Button size="sm" variant="ghost" onClick={() => setLaunchOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" type="submit">
                Launch instance
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

/* =====================================================================
   Sub-page ①: Overview (Agent scheduled brief + Create New Instance)
   ===================================================================== */

function SetOverviewView({
  set,
  instances,
  backends,
  onLaunch,
  onGoTab,
  onFork,
}: {
  set: ComputeSet;
  instances: ReturnType<typeof useComputeSets>['instances'];
  backends: Backend[];
  onLaunch: () => void;
  onGoTab: (tab: ComputeSetTab) => void;
  onFork: () => void;
}) {
  const defaultBackend = backends.find((b) => b.id === set.defaultBackendId);

  return (
    <>
      <ComputeTopologyCard
        set={set}
        instances={instances}
        backends={backends}
        onGoTab={onGoTab}
      />

      <section className={s.briefCard} data-set-agent-brief>
        <div className={s.briefHead}>
          <span className={s.briefEyebrow}>
            <StatusDot tone="live" />
            <span>Agent Overview · Updated {formatUpdatedAgo(set.agentBrief.updatedAt)}</span>
          </span>
          <div className={s.briefControls}>
            <select
              className={s.cadenceSelect}
              aria-label="Agent overview update cadence"
              value={set.agentBrief.cadence}
              onChange={(e) => {
                setSetCadence(set.id, e.target.value as ComputeCadence);
                pushToast({
                  message: `Brief cadence set to ${COMPUTE_CADENCE_LABEL[e.target.value as ComputeCadence]}`,
                  tone: 'plain',
                });
              }}
            >
              {COMPUTE_CADENCES.map((c) => (
                <option key={c} value={c}>
                  {COMPUTE_CADENCE_LABEL[c]}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              onClick={() => {
                refreshSetAgentBrief(set.id);
                pushToast({ message: 'Agent overview refreshed', tone: 'plain' });
              }}
              data-brief-refresh
            >
              Refresh
            </Button>
          </div>
        </div>

        <p className={s.briefPurpose}>{set.agentBrief.purpose}</p>
        <p className={s.briefObs}>{set.agentBrief.statusObservation}</p>

        <ul className={s.tipList}>
          {set.agentBrief.adaptationTips.map((tip, i) => (
            <li key={i} className={s.tipRow}>
              <span className={s.tipBullet}>0{i + 1}</span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>

        <div className={s.briefMetrics}>
          <span>{set.nodes.length} DAG stages</span>
          <span>{set.boundBackendIds.length} bound devices</span>
          <span>{set.runsCount} total runs</span>
          <span>{set.successRatePct}% parity rate</span>
          <button
            type="button"
            className={s.backLink}
            style={{ marginLeft: 'auto' }}
            onClick={set.origin === 'custom' ? () => onGoTab('architecture') : onFork}
          >
            {set.origin === 'custom' ? 'Edit Architecture →' : 'Fork to customize →'}
          </button>
        </div>
      </section>

      <div className={s.overviewGrid}>
        <button type="button" className={s.launchBlock} onClick={onLaunch} data-overview-launch>
          <div>
            <p className={s.launchTitle}>+ Create new instance</p>
            <p className={s.launchSub}>
              Configure parameters, bind an execution target, and start a fresh task.
            </p>
          </div>
          <span className={s.launchFoot}>
            Default target: {defaultBackend?.name ?? 'Local Workstation'} →
          </span>
        </button>

        <div className={s.snapshotCard}>
          <div className={s.snapshotHead}>
            <span className={s.sectionTitle}>Recent instances</span>
            <button type="button" className={s.backLink} onClick={() => onGoTab('instances')}>
              Manage all →
            </button>
          </div>
          {instances.length === 0 ? (
            <p className={s.briefObs}>No instances launched yet for this Compute Set.</p>
          ) : (
            instances.slice(0, 3).map((inst) => (
              <button
                key={inst.id}
                type="button"
                className={s.snapshotRow}
                onClick={() => onGoTab('instances')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <StatusDot tone={toneForInstance(inst.state)} pulse={inst.state === 'running'} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {inst.name}
                  </span>
                </span>
                <span className={s.instMono}>{inst.duration}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
}

/* =====================================================================
   Sub-page ②: Instances
   ===================================================================== */

function SetInstancesView({
  instances,
  onLaunch,
}: {
  instances: ReturnType<typeof useComputeSets>['instances'];
  onLaunch: () => void;
}) {
  const [filter, setFilter] = useState<'all' | ComputeSetInstanceState>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return instances.filter((i) => {
      if (filter !== 'all' && i.state !== filter) return false;
      if (!q) return true;
      return `${i.name} ${i.deviceLabel} ${i.paramsSummary}`.toLowerCase().includes(q);
    });
  }, [instances, filter, query]);

  return (
    <>
      <div className={s.filterBar}>
        <div className={s.filterPills} role="tablist" aria-label="Filter instances">
          {(['all', 'running', 'queued', 'paused', 'completed', 'failed'] as const).map((st) => {
            const count = st === 'all' ? instances.length : instances.filter((i) => i.state === st).length;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={filter === st}
                className={[s.filterPill, filter === st ? s.filterPillOn : ''].join(' ').trim()}
                onClick={() => setFilter(st)}
              >
                {st === 'all' ? 'All' : st} {count}
              </button>
            );
          })}
        </div>
        <input
          className={s.fieldInput}
          style={{ width: 200, padding: '5px 10px', fontSize: 12.5 }}
          placeholder="Filter instances…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching instances"
          hint="Launch a fresh instance or clear your active filter."
          action={
            <Button size="sm" variant="primary" onClick={onLaunch}>
              + Create new instance
            </Button>
          }
        />
      ) : (
        <div className={s.instanceList} data-set-instances>
          {filtered.map((inst) => (
            <div key={inst.id} className={s.instanceCard}>
              <div className={s.instTop}>
                <div className={s.instIdentity}>
                  <StatusDot tone={toneForInstance(inst.state)} pulse={inst.state === 'running'} />
                  <span className={s.instName}>{inst.name}</span>
                  <span className={s.instMono}>{inst.deviceLabel}</span>
                  <span className={s.instMono}>· {inst.duration}</span>
                </div>

                <div className={s.instActions}>
                  {inst.state === 'running' ? (
                    <Button size="sm" onClick={() => setInstanceState(inst.id, 'paused')}>
                      Pause
                    </Button>
                  ) : inst.state === 'paused' || inst.state === 'cancelled' || inst.state === 'failed' ? (
                    <Button size="sm" onClick={() => setInstanceState(inst.id, 'running')}>
                      Resume
                    </Button>
                  ) : null}
                  {inst.state === 'running' || inst.state === 'queued' ? (
                    <Button size="sm" variant="ghost" onClick={() => setInstanceState(inst.id, 'cancelled')}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </div>

              <p className={s.briefObs}>{inst.summary}</p>

              {inst.progress !== undefined ? (
                <div className={s.progressTrack}>
                  <span
                    className={s.progressFill}
                    data-state={inst.state}
                    style={{ width: `${inst.progress}%` }}
                  />
                </div>
              ) : null}

              <div className={s.instTop}>
                <span className={s.instMono}>{inst.paramsSummary}</span>
                <span className={s.instMono}>{inst.telemetryNote}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* =====================================================================
   Sub-page ③: Architecture (Antigravity Dot-Grid DAG Canvas)
   ===================================================================== */

function SetArchitectureView({ set, onFork }: { set: ComputeSet; onFork: () => void }) {
  const [selectedId, setSelectedId] = useState<string>(set.nodes[0]?.id ?? '');
  const [addOpen, setAddOpen] = useState(false);
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeRole, setNodeRole] = useState<ComputeArchNode['role']>('compute');

  const isCustom = set.origin === 'custom';
  const selected = set.nodes.find((n) => n.id === selectedId) ?? set.nodes[0] ?? null;

  const NODE_W = 186;
  const NODE_H = 86;
  const COL_GAP = 246;
  const ROW_GAP = 128;

  const coords = (n: ComputeArchNode) => ({
    x: n.col * COL_GAP,
    y: n.row * ROW_GAP + 14,
  });

  const stageW = Math.max(720, (set.nodes.reduce((m, n) => Math.max(m, n.col), 0) + 1) * COL_GAP);

  return (
    <>
      <div className={s.filterBar}>
        <span className={s.sectionMeta}>
          {set.nodes.length} nodes · {set.edges.length} edges · Dot-grid topology
        </span>
        {isCustom ? (
          <Button size="sm" icon={<IconPlus size={12} />} onClick={() => setAddOpen((v) => !v)}>
            Add stage
          </Button>
        ) : (
          <Button size="sm" icon={<IconBranch size={12} />} onClick={onFork}>
            Fork to edit topology
          </Button>
        )}
      </div>

      {addOpen && isCustom ? (
        <form
          className={s.inspectorBar}
          onSubmit={(e) => {
            e.preventDefault();
            addArchNode(set.id, nodeLabel, nodeRole);
            setNodeLabel('');
            setAddOpen(false);
            pushToast({ message: 'Added DAG stage', tone: 'ok' });
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className={s.fieldInput}
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Stage name (e.g. Rerank, Sanity Check)…"
              value={nodeLabel}
              onChange={(e) => setNodeLabel(e.target.value)}
            />
            <select
              className={s.fieldSelect}
              value={nodeRole}
              onChange={(e) => setNodeRole(e.target.value as ComputeArchNode['role'])}
            >
              <option value="input">Input</option>
              <option value="compute">Compute</option>
              <option value="gate">Gate</option>
              <option value="output">Output</option>
            </select>
            <Button size="sm" variant="primary" type="submit">
              Add
            </Button>
          </div>
        </form>
      ) : null}

      <div className={s.dagCanvas} data-set-dag>
        <div className={s.dagStage} style={{ width: stageW }}>
          <svg className={s.dagSvg} viewBox={`0 0 ${stageW} 274`} aria-hidden>
            <defs>
              <marker
                id="dag-arrow-muted"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 Z" fill="rgba(148,163,184,0.52)" />
              </marker>
              <marker
                id="dag-arrow-lit"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 Z" fill="#3b82f6" />
              </marker>
            </defs>
            {set.edges.map((edge) => {
              const fromNode = set.nodes.find((n) => n.id === edge.from);
              const toNode = set.nodes.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const a = coords(fromNode);
              const b = coords(toNode);
              const x1 = a.x + NODE_W;
              const y1 = a.y + NODE_H / 2;
              const x2 = b.x - 1;
              const y2 = b.y + NODE_H / 2;
              const midX = Math.round((x1 + x2) / 2);
              const isVertical = fromNode.col === toNode.col;
              const r = 8;
              let d = '';
              if (isVertical) {
                d = `M ${a.x + NODE_W / 2} ${a.y + NODE_H} L ${b.x + NODE_W / 2} ${b.y - 1}`;
              } else if (Math.abs(y2 - y1) < 2) {
                d = `M ${x1} ${y1} H ${x2}`;
              } else {
                const dir = y2 > y1 ? 1 : -1;
                d = `M ${x1} ${y1} H ${midX - r} Q ${midX} ${y1} ${midX} ${y1 + dir * r} V ${y2 - dir * r} Q ${midX} ${y2} ${midX + r} ${y2} H ${x2}`;
              }
              const highlighted = selected?.id === edge.from || selected?.id === edge.to;
              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={highlighted ? '#3b82f6' : 'rgba(148,163,184,0.42)'}
                  strokeWidth={highlighted ? 1.65 : 1.25}
                  markerEnd={highlighted ? 'url(#dag-arrow-lit)' : 'url(#dag-arrow-muted)'}
                />
              );
            })}
          </svg>

          {set.nodes.map((node) => {
            const pos = coords(node);
            const active = selected?.id === node.id;
            return (
              <button
                key={node.id}
                type="button"
                className={[s.dagNode, active ? s.dagNodeActive : ''].join(' ').trim()}
                style={{ left: pos.x, top: pos.y }}
                data-dag-node={node.id}
                onClick={() => setSelectedId(node.id)}
              >
                <span className={s.dagNodeInner}>
                  <span className={s.dagNodeHead}>
                    <span className={s.dagCode}>{node.code}</span>
                    <span className={s.dagRole} data-role={node.role}>
                      {node.role}
                    </span>
                  </span>
                  <span className={s.dagNodeBody}>
                    <span className={s.dagLabel}>{node.label}</span>
                    <span className={s.dagRuntime}>{node.runtime}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected ? (
        <div className={s.inspectorBar} data-dag-inspector>
          <div className={s.inspectorTop}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className={s.dagCode}>{selected.code}</span>
              <span className={s.instName}>{selected.label}</span>
              <span className={s.dagRole} data-role={selected.role}>
                {selected.role}
              </span>
            </div>
            {isCustom && set.nodes.length > 1 ? (
              <Button
                size="sm"
                variant="ghost"
                icon={<IconTrash size={12} />}
                onClick={() => {
                  removeArchNode(set.id, selected.id);
                  setSelectedId(set.nodes[0]?.id ?? '');
                }}
              >
                Remove stage
              </Button>
            ) : null}
          </div>

          <p className={s.briefObs}>{selected.summary}</p>

          {selected.params && Object.keys(selected.params).length > 0 ? (
            <div className={s.paramGrid}>
              {Object.entries(selected.params).map(([k, v]) => (
                <span key={k} className={s.paramChip}>
                  {k}: {v}
                </span>
              ))}
            </div>
          ) : null}

          {isCustom ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
              <input
                className={s.fieldInput}
                style={{ fontSize: 12.5, padding: '5px 9px', flex: 1, minWidth: 160 }}
                value={selected.label}
                aria-label="Edit stage name"
                onChange={(e) => updateArchNode(set.id, selected.id, { label: e.target.value })}
              />
              <input
                className={s.fieldInput}
                style={{ fontSize: 12.5, padding: '5px 9px', width: 170 }}
                value={selected.runtime}
                aria-label="Edit stage runtime"
                onChange={(e) => updateArchNode(set.id, selected.id, { runtime: e.target.value })}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/* =====================================================================
   Sub-page ④: Devices (Tonal color blocks reusing Compute v2 pool)
   ===================================================================== */

function SetDevicesView({ set, backends }: { set: ComputeSet; backends: Backend[] }) {
  const instances = instancesView();
  const bound = backends.filter((b) => set.boundBackendIds.includes(b.id));
  const available = backends.filter((b) => !set.boundBackendIds.includes(b.id));
  const catalogExtra = BACKEND_CATALOG.filter((c) => !backends.some((b) => b.type === c.type));

  const renderBackendCard = (b: Backend, isBound: boolean) => {
    const isDefault = set.defaultBackendId === b.id;
    const hostCount = instances.filter((i) => i.backendId === b.id).length;
    return (
      <div
        key={b.id}
        className={s.deviceCard}
        data-kind={b.type}
        data-status={b.status}
        data-device-card={b.id}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className={s.deviceHead}>
            <div className={s.deviceIdentity}>
              <ComputeBrandIcon kind={b.type} size={18} framed />
              <div className={s.deviceTitleGroup}>
                <span className={s.deviceName}>{b.name}</span>
                <span className={s.deviceSpec}>
                  {BACKEND_TYPE_LABEL[b.type]} · {b.status}
                  {hostCount > 0 ? ` · ${hostCount} host${hostCount === 1 ? '' : 's'}` : ''}
                </span>
              </div>
            </div>
            <StatusDot
              tone={
                b.status === 'ready'
                  ? 'ok'
                  : b.status === 'unverified'
                    ? 'warn'
                    : 'error'
              }
            />
          </div>
          <p className={s.briefObs}>{b.blurb}</p>
        </div>

        <div className={s.deviceFoot}>
          {isBound ? (
            <>
              {isDefault ? (
                <span className={s.launchFoot}>Default target</span>
              ) : (
                <button
                  type="button"
                  className={s.backLink}
                  onClick={() => {
                    setSetDefaultBackend(set.id, b.id, b.name);
                    pushToast({ message: `Default device: ${b.name}`, tone: 'plain' });
                  }}
                >
                  Set default
                </button>
              )}
              <button
                type="button"
                className={s.backLink}
                onClick={() => {
                  toggleBindBackend(set.id, b.id, b.name);
                  pushToast({ message: `Unbound ${b.name}`, tone: 'plain' });
                }}
              >
                Unbind
              </button>
            </>
          ) : (
            <button
              type="button"
              className={s.launchFoot}
              onClick={() => {
                toggleBindBackend(set.id, b.id, b.name);
                pushToast({ message: `Bound ${b.name}`, tone: 'ok' });
              }}
            >
              + Bind to Compute Set
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section className={s.section}>
        <div className={s.sectionHead}>
          <h2 className={s.sectionTitle}>Bound devices · {bound.length}</h2>
          <Link to={routes.computeAddBackend()} className={s.legacyLink}>
            + Connect SSH / Cloud / Cluster
          </Link>
        </div>
        {bound.length === 0 ? (
          <EmptyState
            title="No devices bound yet"
            hint="Bind a local machine, SSH server, or cluster queue from the pool below."
          />
        ) : (
          <div className={s.deviceGrid} data-set-devices>
            {bound.map((b) => renderBackendCard(b, true))}
          </div>
        )}
      </section>

      <section className={s.section}>
        <div className={s.sectionHead}>
          <h2 className={s.sectionTitle}>Available pool · Local, SSH &amp; Cloud</h2>
        </div>
        <div className={s.deviceGrid}>
          {available.map((b) => renderBackendCard(b, false))}
          {catalogExtra.slice(0, 3).map((c) => (
            <div key={c.id} className={s.deviceCard} data-kind={c.type}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className={s.deviceIdentity}>
                  <ComputeBrandIcon kind={c.type} size={18} framed />
                  <div className={s.deviceTitleGroup}>
                    <span className={s.deviceName}>{c.name}</span>
                    <span className={s.deviceSpec}>{BACKEND_TYPE_LABEL[c.type]} · not configured</span>
                  </div>
                </div>
                <p className={s.briefObs}>{c.blurb}</p>
              </div>
              <div className={s.deviceFoot}>
                <Link to={`${routes.computeAddBackend()}?type=${c.type}`} className={s.backLink}>
                  Configure →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* =====================================================================
   Sub-page ⑤: Persistent Right Agent / Coworker Drawer
   ===================================================================== */

function ComputeAgentDrawer({
  set,
  activeTab,
  coworkerId,
  messages,
  onClose,
}: {
  set: ComputeSet;
  activeTab: ComputeSetTab;
  coworkerId: string;
  messages: ReturnType<typeof useComputeSets>['agentMessages'][string];
  onClose: () => void;
}) {
  const coworkers = coworkersView();
  const selection = useAiSelection();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [cwOpen, setCwOpen] = useState(false);

  const activeCw = coworkers.find((c) => c.id === coworkerId) ?? coworkers[0];

  const sendPrompt = async (prompt: string) => {
    const clean = prompt.trim();
    if (!clean || sending) return;
    setInput('');
    appendAgentMessage(set.id, 'user', clean);
    setSending(true);

    const contextPrefix = `You are ${activeCw?.name ?? 'a Thylas assistant'} helping inside Compute Set "${set.name}" (tab: ${activeTab}, ${set.nodes.length} nodes, ${set.boundBackendIds.length} bound devices). Reply concisely.\n\nUser: ${clean}`;
    const res = await ask(contextPrefix, undefined, selection);
    setSending(false);

    if (res.ok) {
      appendAgentMessage(set.id, 'assistant', res.answer.text, activeCw?.id);
    } else {
      appendAgentMessage(
        set.id,
        'assistant',
        `Local AI endpoint offline — quick context note for “${set.name}”:\n• Currently viewing ${activeTab} (${set.nodes.length} DAG stages, ${set.boundBackendIds.length} bound devices).\n• Tip: ${set.agentBrief.adaptationTips[0] ?? 'Fork to MyBase to customize stages.'}`,
        activeCw?.id,
      );
    }
  };

  return (
    <aside className={s.agentDrawer} aria-label="Compute Set Agent drawer" data-compute-agent-drawer>
      <div className={s.agentHead}>
        <div className={s.cwPicker}>
          <button
            type="button"
            className={s.cwTrigger}
            aria-label="Choose Coworker"
            aria-haspopup="listbox"
            aria-expanded={cwOpen}
            onClick={() => setCwOpen((prev) => !prev)}
            data-agent-coworker-select
          >
            {activeCw ? <CoworkerAvatar id={activeCw.id} size={22} /> : null}
            <span className={s.cwTriggerName}>{activeCw?.name ?? 'Coworker'}</span>
            <svg
              className={s.cwChevron}
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden
            >
              <path
                d="M3 4.5 6 7.5 9 4.5"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          {cwOpen ? (
            <>
              <div
                className={s.cwScrim}
                aria-hidden
                onClick={() => setCwOpen(false)}
              />
              <div className={s.cwMenu} role="listbox" aria-label="Coworkers">
                {coworkers.map((cw) => {
                  const selected = cw.id === activeCw?.id;
                  return (
                    <button
                      key={cw.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={[s.cwOption, selected ? s.cwOptionOn : ''].join(' ').trim()}
                      onClick={() => {
                        setAgentCoworker(cw.id);
                        setCwOpen(false);
                      }}
                    >
                      <CoworkerAvatar id={cw.id} size={20} />
                      <span className={s.cwOptionName}>{cw.name}</span>
                      {selected ? (
                        <span className={s.cwCheck} aria-hidden>
                          ✓
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
        <button
          type="button"
          className={s.agentCloseBtn}
          aria-label="Close Agent drawer"
          onClick={onClose}
        >
          <IconClose size={13} />
        </button>
      </div>

      <div className={s.agentContextBar}>
        Context: {set.name} · {activeTab}
      </div>

      <div className={s.agentChips}>
        <button
          type="button"
          className={s.agentChip}
          onClick={() => void sendPrompt('Explain this architecture and bottleneck risks.')}
        >
          Explain DAG
        </button>
        <button
          type="button"
          className={s.agentChip}
          onClick={() => void sendPrompt('Suggest 2 ways to adapt this Compute Set for faster iteration.')}
        >
          Suggest remix
        </button>
        <button
          type="button"
          className={s.agentChip}
          onClick={() => {
            refreshSetAgentBrief(set.id);
            pushToast({ message: 'Refreshed Agent overview', tone: 'plain' });
          }}
        >
          Refresh overview
        </button>
      </div>

      <div className={s.agentStream}>
        {messages.length === 0 ? (
          <div className={s.agentEmpty}>
            Ask {activeCw?.name ?? 'your Coworker'} to explain this Compute Set, propose DAG
            modifications, or troubleshoot bound devices. Stays open as you switch tabs.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={[
                s.agentMsg,
                m.role === 'user' ? s.agentMsgUser : s.agentMsgAssistant,
              ].join(' ')}
            >
              {m.text}
            </div>
          ))
        )}
        {sending ? <div className={s.agentEmpty}>Thinking…</div> : null}
      </div>

      <div className={s.agentComposer}>
        <textarea
          className={s.agentInput}
          placeholder={`Ask ${activeCw?.name ?? 'Coworker'} about ${set.name}…`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendPrompt(input);
            }
          }}
        />
        <div className={s.agentComposerFoot}>
          <ModelSwitcher size="sm" align="left" placement="up" />
          <Button
            size="sm"
            variant="primary"
            disabled={!input.trim() || sending}
            onClick={() => void sendPrompt(input)}
            icon={<IconArrow size={12} />}
          >
            Send
          </Button>
        </div>
      </div>
    </aside>
  );
}

/* =====================================================================
   Sub-page ⑥: History (Notion-style borderless timeline)
   ===================================================================== */

function SetHistoryView({
  events,
  onGoTab,
}: {
  events: ReturnType<typeof useComputeSets>['history'];
  onGoTab: (tab: ComputeSetTab) => void;
}) {
  const [kind, setKind] = useState<'all' | ComputeHistoryKind>('all');

  const filtered = events.filter((e) => kind === 'all' || e.kind === kind);
  const buckets: Array<'Today' | 'Yesterday' | 'Earlier'> = ['Today', 'Yesterday', 'Earlier'];

  return (
    <>
      <div className={s.filterPills} role="tablist" aria-label="Filter history">
        {(['all', 'run', 'edit', 'fork', 'device', 'ai'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={[s.filterPill, kind === k ? s.filterPillOn : ''].join(' ').trim()}
            onClick={() => setKind(k)}
          >
            {k === 'all' ? 'All' : k}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No events yet" hint="Actions, forks, runs, and Agent refreshes appear here." />
      ) : (
        buckets.map((bucket) => {
          const rows = filtered.filter((e) => e.bucket === bucket);
          if (rows.length === 0) return null;
          return (
            <div key={bucket} className={s.historyGroup} data-set-history>
              <span className={s.historyBucket}>{bucket}</span>
              {rows.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className={s.historyRow}
                  onClick={() => ev.targetTab && onGoTab(ev.targetTab)}
                >
                  <span className={s.historyTime}>{ev.time}</span>
                  <span className={s.historyCopy}>
                    <span className={s.historyTitle}>{ev.title}</span>
                    <span className={s.historyDetail}>{ev.detail}</span>
                  </span>
                  <span className={s.historyKind}>{ev.kind}</span>
                </button>
              ))}
            </div>
          );
        })
      )}
    </>
  );
}
