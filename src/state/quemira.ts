/**
 * Persistent client-side store for Quemira (GSC Core) Grid & Starfield views.
 *
 * Uses `useSyncExternalStore` backed by `localStorage` (`thylas:quemira:v1`).
 * Seed arrays remain untouched; user captures, proposal decisions, cluster
 * renames, membership additions, automation toggles, profile edits, and view
 * preferences persist cleanly across reloads.
 */
import { useSyncExternalStore } from 'react';
import {
  QUEMIRA_ACTIVITY_LOG,
  QUEMIRA_AUTOMATIONS,
  QUEMIRA_CLUSTERS,
  QUEMIRA_EDGES,
  QUEMIRA_NODES,
  QUEMIRA_PROFILE_ITEMS,
  QUEMIRA_PROPOSALS,
} from '../data/quemiraSeeds';
import type {
  QuemiraActivityEntry,
  QuemiraAutomation,
  QuemiraCluster,
  QuemiraEdge,
  QuemiraNode,
  QuemiraNodeKind,
  QuemiraProfileItem,
  QuemiraProposal,
  QuemiraProposalState,
} from '../lib/quemira';

const KEY = 'thylas:quemira:v1';

export type QuemiraPrefs = {
  clusterView: 'gallery' | 'wall';
  libraryLayout: 'grid' | 'list';
  density: 'comfortable' | 'compact';
  sideCollapsed: boolean;
};

export type QuemiraStoreState = {
  version: 1;
  customNodes: QuemiraNode[];
  proposalStates: Record<string, QuemiraProposalState>;
  clusterNames: Record<string, string>;
  /** Extra member links added by user: clusterId -> nodeId[]. */
  addedMembers: Record<string, string[]>;
  automationEnabled: Record<string, boolean>;
  automationLastRun: Record<string, string>;
  profilePromoted: string[];
  profileDismissed: string[];
  customProfileItems: QuemiraProfileItem[];
  customActivity: QuemiraActivityEntry[];
  prefs: QuemiraPrefs;
};

const DEFAULT_PREFS: QuemiraPrefs = {
  clusterView: 'gallery',
  libraryLayout: 'grid',
  density: 'comfortable',
  sideCollapsed: false,
};

const EMPTY: QuemiraStoreState = {
  version: 1,
  customNodes: [],
  proposalStates: {},
  clusterNames: {},
  addedMembers: {},
  automationEnabled: {},
  automationLastRun: {},
  profilePromoted: [],
  profileDismissed: [],
  customProfileItems: [],
  customActivity: [],
  prefs: DEFAULT_PREFS,
};

function read(): QuemiraStoreState {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<QuemiraStoreState>;
    if (parsed.version !== 1) return EMPTY;
    return {
      ...EMPTY,
      ...parsed,
      prefs: { ...DEFAULT_PREFS, ...(parsed.prefs ?? {}) },
    };
  } catch {
    return EMPTY;
  }
}

let snapshot: QuemiraStoreState = read();
const listeners = new Set<() => void>();

function commit(next: QuemiraStoreState): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useQuemira(): QuemiraStoreState {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

/* ---- Derived Views (seed + user overlays) ------------------------------ */

export function getQuemiraNodes(state: QuemiraStoreState = snapshot): QuemiraNode[] {
  const base = QUEMIRA_NODES.map((n) => {
    const extraClusters = Object.entries(state.addedMembers)
      .filter(([, ids]) => ids.includes(n.id))
      .map(([clId]) => clId);
    if (extraClusters.length === 0) return n;
    return { ...n, clusterIds: Array.from(new Set([...n.clusterIds, ...extraClusters])) };
  });
  return [...state.customNodes, ...base];
}

export function getQuemiraClusters(state: QuemiraStoreState = snapshot): QuemiraCluster[] {
  return QUEMIRA_CLUSTERS.map((cl) => {
    const renamed = state.clusterNames[cl.id];
    const hasPendingRename =
      QUEMIRA_PROPOSALS.some(
        (p) =>
          p.targetClusterId === cl.id &&
          p.kind === 'rename_cluster' &&
          (state.proposalStates[p.id] ?? p.state) === 'pending',
      );
    return {
      ...cl,
      name: renamed ?? cl.name,
      pendingNameProposal: hasPendingRename ? cl.pendingNameProposal : undefined,
    };
  });
}

export function getQuemiraEdges(): QuemiraEdge[] {
  return QUEMIRA_EDGES;
}

export function getQuemiraProposals(state: QuemiraStoreState = snapshot): QuemiraProposal[] {
  return QUEMIRA_PROPOSALS.map((p) => ({
    ...p,
    state: state.proposalStates[p.id] ?? p.state,
  }));
}

export function getQuemiraAutomations(state: QuemiraStoreState = snapshot): QuemiraAutomation[] {
  return QUEMIRA_AUTOMATIONS.map((a) => ({
    ...a,
    enabled: state.automationEnabled[a.id] ?? a.enabled,
    lastRunLabel: state.automationLastRun[a.id] ?? a.lastRunLabel,
  }));
}

export function getQuemiraProfileItems(state: QuemiraStoreState = snapshot): QuemiraProfileItem[] {
  const dismissed = new Set(state.profileDismissed);
  const promoted = new Set(state.profilePromoted);
  const base = QUEMIRA_PROFILE_ITEMS.filter((i) => !dismissed.has(i.id)).map((i) =>
    promoted.has(i.id)
      ? { ...i, track: 'explicit' as const, confidence: 100, pinned: true, decayDaysLeft: undefined }
      : i,
  );
  return [...state.customProfileItems, ...base];
}

export function getQuemiraActivity(state: QuemiraStoreState = snapshot): QuemiraActivityEntry[] {
  return [...state.customActivity, ...QUEMIRA_ACTIVITY_LOG].slice(0, 12);
}

/* ---- Mutations --------------------------------------------------------- */

function pushActivity(entry: Omit<QuemiraActivityEntry, 'id' | 'timeLabel'>): QuemiraActivityEntry[] {
  return [
    {
      ...entry,
      id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      timeLabel: '刚刚',
    },
    ...snapshot.customActivity,
  ].slice(0, 10);
}

export function decideProposal(id: string, decision: 'accepted' | 'dismissed'): void {
  const prop = QUEMIRA_PROPOSALS.find((p) => p.id === id);
  if (!prop) return;

  const nextNames = { ...snapshot.clusterNames };
  const nextMembers = { ...snapshot.addedMembers };

  if (decision === 'accepted') {
    if (prop.kind === 'rename_cluster' && prop.targetClusterId && prop.suggestedValue) {
      nextNames[prop.targetClusterId] = prop.suggestedValue;
    }
    if (prop.kind === 'link_object' && prop.targetClusterId && prop.targetNodeId) {
      const existing = nextMembers[prop.targetClusterId] ?? [];
      if (!existing.includes(prop.targetNodeId)) {
        nextMembers[prop.targetClusterId] = [...existing, prop.targetNodeId];
      }
    }
  }

  commit({
    ...snapshot,
    proposalStates: { ...snapshot.proposalStates, [id]: decision },
    clusterNames: nextNames,
    addedMembers: nextMembers,
    customActivity: pushActivity({
      actor: 'user',
      verb: decision === 'accepted' ? '采纳了提案' : '忽略了提案',
      targetTitle: prop.suggestedValue ? `${prop.title} → ${prop.suggestedValue}` : prop.title,
      targetClusterId: prop.targetClusterId,
      targetNodeId: prop.targetNodeId,
    }),
  });
}

export function renameCluster(clusterId: string, newName: string): void {
  const clean = newName.trim();
  if (!clean) return;
  commit({
    ...snapshot,
    clusterNames: { ...snapshot.clusterNames, [clusterId]: clean },
    customActivity: pushActivity({
      actor: 'user',
      verb: '重命名了关联组',
      targetTitle: clean,
      targetClusterId: clusterId,
    }),
  });
}

export function addNodeToCluster(clusterId: string, nodeId: string): void {
  const existing = snapshot.addedMembers[clusterId] ?? [];
  if (existing.includes(nodeId)) return;
  const node = getQuemiraNodes(snapshot).find((n) => n.id === nodeId);
  commit({
    ...snapshot,
    addedMembers: { ...snapshot.addedMembers, [clusterId]: [...existing, nodeId] },
    customActivity: pushActivity({
      actor: 'user',
      verb: '将条目归入关联组',
      targetTitle: node?.title ?? nodeId,
      targetClusterId: clusterId,
      targetNodeId: nodeId,
    }),
  });
}

export function captureQuickNote(
  rawText: string,
  kind: QuemiraNodeKind = 'memory',
  clusterId?: string,
): QuemiraNode | null {
  const clean = rawText.trim();
  if (!clean) return null;
  const today = new Date().toISOString().slice(0, 10);
  const title = clean.length > 42 ? `${clean.slice(0, 42).trimEnd()}…` : clean;
  const node: QuemiraNode = {
    id: `cap-${Date.now().toString(36)}`,
    kind,
    title,
    summary: clean,
    sourceLabel: 'quick-capture',
    origin: 'user',
    status: 'draft',
    clusterIds: clusterId ? [clusterId] : ['cl-launch'],
    ...(kind === 'source' ? { memoryCount: 0 } : {}),
    x: -40 + (snapshot.customNodes.length % 5) * 32,
    y: 40 + (snapshot.customNodes.length % 4) * 28,
    epoch: today,
  };
  commit({
    ...snapshot,
    customNodes: [node, ...snapshot.customNodes],
    customActivity: pushActivity({
      actor: 'user',
      verb: '快速捕获了草稿',
      targetTitle: node.title,
      targetNodeId: node.id,
      targetClusterId: node.clusterIds[0],
    }),
  });
  return node;
}

export function toggleAutomation(id: string): void {
  const cur = getQuemiraAutomations(snapshot).find((a) => a.id === id);
  if (!cur) return;
  commit({
    ...snapshot,
    automationEnabled: { ...snapshot.automationEnabled, [id]: !cur.enabled },
  });
}

export function runAutomationPreview(id: string): void {
  const cur = getQuemiraAutomations(snapshot).find((a) => a.id === id);
  if (!cur) return;
  commit({
    ...snapshot,
    automationLastRun: { ...snapshot.automationLastRun, [id]: '刚刚（预览执行）' },
    customActivity: pushActivity({
      actor: 'sync',
      verb: '试运行了自动化规则',
      targetTitle: cur.name,
    }),
  });
}

export function promoteProfileItem(id: string): void {
  if (snapshot.profilePromoted.includes(id)) return;
  commit({
    ...snapshot,
    profilePromoted: [...snapshot.profilePromoted, id],
  });
}

export function dismissProfileItem(id: string): void {
  if (snapshot.profileDismissed.includes(id)) return;
  commit({
    ...snapshot,
    profileDismissed: [...snapshot.profileDismissed, id],
  });
}

export function addExplicitProfileItem(label: string): void {
  const clean = label.trim();
  if (!clean) return;
  commit({
    ...snapshot,
    customProfileItems: [
      {
        id: `pf-user-${Date.now().toString(36)}`,
        track: 'explicit',
        label: clean,
        evidence: '由你在画像页手动添加',
        confidence: 100,
        pinned: true,
      },
      ...snapshot.customProfileItems,
    ],
  });
}

export function setQuemiraPrefs(patch: Partial<QuemiraPrefs>): void {
  commit({
    ...snapshot,
    prefs: { ...snapshot.prefs, ...patch },
  });
}
