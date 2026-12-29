/**
 * Client-side persistence store for Compute v3 (`thylas:compute-sets:v1`).
 *
 * Manages Compute Sets (Official / Community / MyBase custom + forked),
 * instances, DAG edits, device bindings, Agent overview schedule, right
 * sidebar expansion state, and per-set Agent chat threads.
 */
import { useSyncExternalStore } from 'react';
import {
  SEED_COMPUTE_SETS,
  SEED_SET_HISTORY,
  SEED_SET_INSTANCES,
} from '../data/computeSets';
import {
  buildCustomComputeSet,
  buildForkedComputeSet,
  type ComputeArchNode,
  type ComputeCadence,
  type ComputeHistoryEvent,
  type ComputeHistoryKind,
  type ComputeSet,
  type ComputeSetInstance,
  type ComputeSetInstanceState,
  type ComputeSetTab,
} from '../lib/compute-sets';

const KEY = 'thylas:compute-sets:v1';

export type ComputeAgentMsg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  coworkerId?: string;
  at: number;
};

type State = {
  sets: ComputeSet[];
  instances: ComputeSetInstance[];
  history: ComputeHistoryEvent[];
  rightRailExpanded: boolean;
  agentDrawerOpen: boolean;
  agentCoworkerId: string;
  agentMessages: Record<string, ComputeAgentMsg[]>;
};

const SEED_STATE: State = {
  sets: SEED_COMPUTE_SETS,
  instances: SEED_SET_INSTANCES,
  history: SEED_SET_HISTORY,
  rightRailExpanded: false,
  agentDrawerOpen: false,
  agentCoworkerId: 'cw-reviewer',
  agentMessages: {},
};

function load(): State {
  if (typeof localStorage === 'undefined') return SEED_STATE;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return SEED_STATE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return SEED_STATE;
    const p = parsed as Partial<State> & { version?: unknown };
    if (p.version !== 1 || !Array.isArray(p.sets) || p.sets.length === 0) return SEED_STATE;
    return {
      sets: p.sets,
      instances: Array.isArray(p.instances) ? p.instances : SEED_SET_INSTANCES,
      history: Array.isArray(p.history) ? p.history : SEED_SET_HISTORY,
      rightRailExpanded: Boolean(p.rightRailExpanded),
      agentDrawerOpen: Boolean(p.agentDrawerOpen),
      agentCoworkerId:
        typeof p.agentCoworkerId === 'string' && p.agentCoworkerId
          ? p.agentCoworkerId
          : 'cw-reviewer',
      agentMessages:
        p.agentMessages && typeof p.agentMessages === 'object' ? p.agentMessages : {},
    };
  } catch {
    return SEED_STATE;
  }
}

let state: State = load();
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

function persist(next: State): void {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, ...next }));
  } catch {
    /* ignore quota/private mode */
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): State => state;

function nowClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function addHistory(
  history: ComputeHistoryEvent[],
  setId: string,
  kind: ComputeHistoryKind,
  title: string,
  detail: string,
  targetTab?: ComputeSetTab,
): ComputeHistoryEvent[] {
  const event: ComputeHistoryEvent = {
    id: makeId('ev'),
    setId,
    kind,
    bucket: 'Today',
    time: nowClock(),
    title,
    detail,
    targetTab,
  };
  return [event, ...history].slice(0, 120);
}

export function useComputeSets(): State {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getComputeSet(setId: string | undefined): ComputeSet | undefined {
  if (!setId) return undefined;
  return state.sets.find((s) => s.id === setId);
}

export function forkComputeSet(sourceId: string, customName?: string): ComputeSet | null {
  const source = state.sets.find((s) => s.id === sourceId);
  if (!source) return null;
  const forked = buildForkedComputeSet(source, makeId('cs-my'), Date.now(), customName);
  const history = addHistory(
    state.history,
    forked.id,
    'fork',
    `Forked from ${source.name}`,
    `Created editable MyBase copy “${forked.name}”.`,
    'architecture',
  );
  persist({ ...state, sets: [forked, ...state.sets], history });
  return forked;
}

export function createCustomComputeSet(
  name: string,
  subtitle: string,
  defaultBackendId = 'b-local',
): ComputeSet {
  const created = buildCustomComputeSet(makeId('cs-my'), name, subtitle, defaultBackendId, Date.now());
  const history = addHistory(
    state.history,
    created.id,
    'edit',
    `Created custom Compute Set “${created.name}”`,
    'Ready for node customization and device binding.',
    'overview',
  );
  persist({ ...state, sets: [created, ...state.sets], history });
  return created;
}

export function updateComputeSetMeta(
  setId: string,
  patch: Partial<Pick<ComputeSet, 'name' | 'subtitle' | 'tags'>>,
): void {
  const sets = state.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s));
  const history = addHistory(
    state.history,
    setId,
    'edit',
    'Updated Compute Set metadata',
    patch.name ? `Renamed to “${patch.name}”.` : 'Saved updated description and tags.',
    'overview',
  );
  persist({ ...state, sets, history });
}

export function deleteCustomComputeSet(setId: string): boolean {
  const target = state.sets.find((s) => s.id === setId);
  if (!target || target.origin !== 'custom') return false;
  persist({
    ...state,
    sets: state.sets.filter((s) => s.id !== setId),
    instances: state.instances.filter((i) => i.setId !== setId),
    history: state.history.filter((h) => h.setId !== setId),
  });
  return true;
}

/* ---- Agent Overview schedule & refresh ---- */

export function setSetCadence(setId: string, cadence: ComputeCadence): void {
  const sets = state.sets.map((s) =>
    s.id === setId ? { ...s, agentBrief: { ...s.agentBrief, cadence } } : s,
  );
  persist({ ...state, sets });
}

export function refreshSetAgentBrief(setId: string): void {
  const target = state.sets.find((s) => s.id === setId);
  if (!target) return;
  const setInsts = state.instances.filter((i) => i.setId === setId);
  const running = setInsts.filter((i) => i.state === 'running').length;
  const failed = setInsts.filter((i) => i.state === 'failed').length;
  const observation =
    running > 0
      ? `${running} active instance${running === 1 ? '' : 's'} running across ${target.boundBackendIds.length} bound device${target.boundBackendIds.length === 1 ? '' : 's'}${failed > 0 ? ` · ${failed} failed requiring inspection.` : '.'}`
      : `Idle · ${target.nodes.length} DAG stages ready across ${target.boundBackendIds.length} bound device${target.boundBackendIds.length === 1 ? '' : 's'}. Launch an instance when ready.`;

  const sets = state.sets.map((s) =>
    s.id === setId
      ? {
          ...s,
          agentBrief: {
            ...s.agentBrief,
            statusObservation: observation,
            updatedAt: Date.now(),
          },
        }
      : s,
  );
  const history = addHistory(
    state.history,
    setId,
    'ai',
    'Agent overview refreshed',
    `Synthesized live status across ${setInsts.length} instances and ${target.nodes.length} stages.`,
    'overview',
  );
  persist({ ...state, sets, history });
}

/* ---- Devices ---- */

export function toggleBindBackend(setId: string, backendId: string, label: string): boolean {
  let bound = false;
  const sets = state.sets.map((s) => {
    if (s.id !== setId) return s;
    const exists = s.boundBackendIds.includes(backendId);
    bound = !exists;
    const nextBound = exists
      ? s.boundBackendIds.filter((id) => id !== backendId)
      : [...s.boundBackendIds, backendId];
    const nextDefault =
      s.defaultBackendId === backendId && exists
        ? (nextBound[0] ?? '')
        : s.defaultBackendId || backendId;
    return { ...s, boundBackendIds: nextBound, defaultBackendId: nextDefault };
  });
  const history = addHistory(
    state.history,
    setId,
    'device',
    `${bound ? 'Bound' : 'Unbound'} device ${label}`,
    bound ? 'Available as target when launching instances.' : 'Removed from this Compute Set.',
    'devices',
  );
  persist({ ...state, sets, history });
  return bound;
}

export function setSetDefaultBackend(setId: string, backendId: string, label: string): void {
  const sets = state.sets.map((s) => {
    if (s.id !== setId) return s;
    const bound = s.boundBackendIds.includes(backendId)
      ? s.boundBackendIds
      : [...s.boundBackendIds, backendId];
    return { ...s, boundBackendIds: bound, defaultBackendId: backendId };
  });
  const history = addHistory(
    state.history,
    setId,
    'device',
    `Default device set to ${label}`,
    'New instances pre-select this target.',
    'devices',
  );
  persist({ ...state, sets, history });
}

/* ---- Instances ---- */

export function createSetInstance(input: {
  setId: string;
  name: string;
  backendId: string;
  deviceLabel: string;
  paramsSummary: string;
}): ComputeSetInstance {
  const inst: ComputeSetInstance = {
    id: makeId('inst'),
    setId: input.setId,
    name: input.name.trim() || `run-${nowClock().replace(':', '')}`,
    state: 'running',
    backendId: input.backendId,
    deviceLabel: input.deviceLabel,
    startedAt: 'just now',
    duration: '0m 01s',
    progress: 8,
    telemetryNote: 'queued locally · awaiting backend stream',
    summary: `Launched from Compute Set on ${input.deviceLabel}.`,
    paramsSummary: input.paramsSummary.trim() || 'default parameters',
  };
  const sets = state.sets.map((s) =>
    s.id === input.setId ? { ...s, runsCount: s.runsCount + 1 } : s,
  );
  const history = addHistory(
    state.history,
    input.setId,
    'run',
    `Launched instance ${inst.name}`,
    `Targeting ${input.deviceLabel} (${inst.paramsSummary}).`,
    'instances',
  );
  persist({
    ...state,
    sets,
    instances: [inst, ...state.instances],
    history,
  });
  return inst;
}

export function setInstanceState(
  instanceId: string,
  nextState: ComputeSetInstanceState,
): void {
  const target = state.instances.find((i) => i.id === instanceId);
  if (!target) return;
  const instances = state.instances.map((i) =>
    i.id === instanceId
      ? {
          ...i,
          state: nextState,
          progress: nextState === 'completed' ? 100 : i.progress,
          telemetryNote:
            nextState === 'paused'
              ? 'paused by operator'
              : nextState === 'cancelled'
                ? 'cancelled by operator'
                : nextState === 'running'
                  ? 'active · running'
                  : i.telemetryNote,
        }
      : i,
  );
  const history = addHistory(
    state.history,
    target.setId,
    'run',
    `Instance ${target.name} → ${nextState}`,
    `State updated on ${target.deviceLabel}.`,
    'instances',
  );
  persist({ ...state, instances, history });
}

/* ---- Architecture DAG edits (MyBase custom sets) ---- */

export function updateArchNode(
  setId: string,
  nodeId: string,
  patch: Partial<Pick<ComputeArchNode, 'label' | 'summary' | 'runtime' | 'backendHint'>>,
): void {
  const sets = state.sets.map((s) =>
    s.id === setId
      ? {
          ...s,
          nodes: s.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
        }
      : s,
  );
  const history = addHistory(
    state.history,
    setId,
    'edit',
    `Updated stage ${patch.label ?? nodeId}`,
    'Architecture DAG configuration saved.',
    'architecture',
  );
  persist({ ...state, sets, history });
}

export function addArchNode(setId: string, label: string, role: ComputeArchNode['role']): void {
  const target = state.sets.find((s) => s.id === setId);
  if (!target) return;
  const maxCol = target.nodes.reduce((m, n) => Math.max(m, n.col), 0);
  const sameColCount = target.nodes.filter((n) => n.col === maxCol).length;
  const nextCode = String(target.nodes.length + 1).padStart(2, '0');
  const node: ComputeArchNode = {
    id: makeId('node'),
    code: nextCode,
    label: label.trim() || `Stage ${nextCode}`,
    role,
    summary: 'Custom stage added in Architecture studio.',
    runtime: role === 'gate' ? 'policy-check' : 'worker',
    backendHint: target.defaultBackendId || 'local',
    col: sameColCount >= 2 ? maxCol + 1 : maxCol,
    row: sameColCount >= 2 ? 0 : sameColCount,
  };
  const last = target.nodes[target.nodes.length - 1];
  const edges = last
    ? [...target.edges, { id: makeId('edge'), from: last.id, to: node.id }]
    : target.edges;
  const sets = state.sets.map((s) =>
    s.id === setId ? { ...s, nodes: [...s.nodes, node], edges } : s,
  );
  const history = addHistory(
    state.history,
    setId,
    'edit',
    `Added stage ${node.code} ${node.label}`,
    `Role: ${role}.`,
    'architecture',
  );
  persist({ ...state, sets, history });
}

export function removeArchNode(setId: string, nodeId: string): void {
  const sets = state.sets.map((s) => {
    if (s.id !== setId) return s;
    const node = s.nodes.find((n) => n.id === nodeId);
    if (!node) return s;
    return {
      ...s,
      nodes: s.nodes.filter((n) => n.id !== nodeId),
      edges: s.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
    };
  });
  const history = addHistory(
    state.history,
    setId,
    'edit',
    `Removed architecture stage`,
    `Deleted node ${nodeId} and connected edges.`,
    'architecture',
  );
  persist({ ...state, sets, history });
}

/* ---- Right Sidebar & Persistent Agent Drawer ---- */

export function setRightRailExpanded(expanded: boolean): void {
  persist({ ...state, rightRailExpanded: expanded });
}

export function setAgentDrawerOpen(open: boolean): void {
  persist({ ...state, agentDrawerOpen: open });
}

export function setAgentCoworker(coworkerId: string): void {
  persist({ ...state, agentCoworkerId: coworkerId });
}

export function appendAgentMessage(
  setId: string,
  role: 'user' | 'assistant',
  text: string,
  coworkerId?: string,
): ComputeAgentMsg {
  const msg: ComputeAgentMsg = {
    id: makeId('msg'),
    role,
    text,
    coworkerId,
    at: Date.now(),
  };
  const existing = state.agentMessages[setId] ?? [];
  persist({
    ...state,
    agentMessages: {
      ...state.agentMessages,
      [setId]: [...existing, msg],
    },
  });
  return msg;
}
