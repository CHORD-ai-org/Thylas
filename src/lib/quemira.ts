/**
 * Pure domain model and graph/provenance helpers for Quemira (GSC Core).
 *
 * Strictly pure (`src/lib/`): no DOM, no React, no storage, no network.
 */

export type QuemiraNodeKind =
  | 'memory'
  | 'source'
  | 'concept'
  | 'decision'
  | 'hypothesis'
  | 'methodology';

export type QuemiraOrigin = 'user' | 'import' | 'agent';

export type QuemiraStatus = 'active' | 'draft' | 'superseded';

export type QuemiraRelation = 'derived_from' | 'references' | 'supports' | 'challenges';

export type QuemiraViewMode = 'starfield' | 'grid';

export type QuemiraLayerFilter = 'all' | 'memory' | 'source' | 'object';

export type QuemiraCluster = {
  id: string;
  name: string;
  description: string;
  center: { x: number; y: number };
  radius: number;
  /** Subtle nebula tint hue (RGB triplet string e.g. "98, 108, 186"). */
  tint: string;
  activity7d: number[];
  pendingNameProposal?: string;
};

export type QuemiraNode = {
  id: string;
  kind: QuemiraNodeKind;
  title: string;
  summary: string;
  sourceLabel?: string;
  origin: QuemiraOrigin;
  status: QuemiraStatus;
  clusterIds: string[];
  /** Number of extracted memories referencing this source (for source nodes). */
  memoryCount?: number;
  x: number;
  y: number;
  /** Epoch day label used for subtle timeline ticks. */
  epoch: string;
};

export type QuemiraEdge = {
  id: string;
  from: string;
  to: string;
  relation: QuemiraRelation;
};

export type ProvenanceTrace = {
  focusId: string;
  /** Upstream source/evidence node IDs directly or transitively derived from. */
  upstreamIds: Set<string>;
  /** Downstream memories/objects derived from or referencing focusId. */
  downstreamIds: Set<string>;
  /** Union of all highlighted node IDs including focusId. */
  highlightedNodeIds: Set<string>;
  /** Highlighted edge IDs connecting the active provenance lineage. */
  highlightedEdgeIds: Set<string>;
};

export const NODE_KIND_LABEL: Record<QuemiraNodeKind, string> = {
  memory: 'Memory',
  source: 'Source',
  concept: 'Concept',
  decision: 'Decision',
  hypothesis: 'Hypothesis',
  methodology: 'Methodology',
};

export function isObjectKind(kind: QuemiraNodeKind): boolean {
  return (
    kind === 'concept' ||
    kind === 'decision' ||
    kind === 'hypothesis' ||
    kind === 'methodology'
  );
}

export function nodeMatchesLayer(node: QuemiraNode, filter: QuemiraLayerFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'memory') return node.kind === 'memory';
  if (filter === 'source') return node.kind === 'source';
  return isObjectKind(node.kind);
}

export function nodeMatchesQuery(node: QuemiraNode, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    node.title,
    node.summary,
    node.sourceLabel ?? '',
    NODE_KIND_LABEL[node.kind],
    node.epoch,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

/**
 * Compute the provenance lineage radiating from `focusId`:
 * - upstream: outgoing `from -> to` edges (`Memory → Source`) up to 2 hops
 * - downstream: incoming edges pointing to `focusId` (`1 hop`)
 */
export function traceProvenance(
  focusId: string,
  edges: readonly QuemiraEdge[],
): ProvenanceTrace {
  const upstreamIds = new Set<string>();
  const downstreamIds = new Set<string>();
  const highlightedEdgeIds = new Set<string>();

  // Walk upstream up to 2 hops (e.g. Decision -> Memory -> Source)
  const visitedUp = new Set<string>([focusId]);
  let frontier: string[] = [focusId];
  for (let depth = 0; depth < 2; depth += 1) {
    const next: string[] = [];
    for (const cur of frontier) {
      for (const e of edges) {
        if (e.from !== cur) continue;
        highlightedEdgeIds.add(e.id);
        if (!visitedUp.has(e.to)) {
          visitedUp.add(e.to);
          upstreamIds.add(e.to);
          next.push(e.to);
        }
      }
    }
    frontier = next;
  }

  // Direct downstream items referencing or derived from focusId
  for (const e of edges) {
    if (e.to === focusId && !upstreamIds.has(e.from)) {
      highlightedEdgeIds.add(e.id);
      downstreamIds.add(e.from);
    }
  }

  const highlightedNodeIds = new Set<string>([focusId, ...upstreamIds, ...downstreamIds]);

  return {
    focusId,
    upstreamIds,
    downstreamIds,
    highlightedNodeIds,
    highlightedEdgeIds,
  };
}

/**
 * Format the sharp electric-cobalt main tag matching the visual reference:
 * `<title> · Memory · Summary · <source>`
 */
export function formatPrimaryTagSub(node: QuemiraNode): string {
  const kindLabel = NODE_KIND_LABEL[node.kind];
  if (node.kind === 'source') {
    const count = node.memoryCount ?? 0;
    return `${count} ${count === 1 ? 'memory' : 'memories'}`;
  }
  const src = node.sourceLabel ? ` · ${node.sourceLabel}` : '';
  return `${kindLabel} · Summary${src}`;
}

export function clampZoom(zoom: number): number {
  return Math.min(2.4, Math.max(0.35, zoom));
}

/* ---- Grid View (Cognitive Vault) domain types & pure helpers ---------- */

export type QuemiraGridSection =
  | 'start'
  | 'overview'
  | 'automations'
  | 'clusters'
  | 'raw'
  | 'objects'
  | 'profile'
  | 'sync';

export type QuemiraProposalKind = 'rename_cluster' | 'promote_memory' | 'link_object';

export type QuemiraProposalState = 'pending' | 'accepted' | 'dismissed';

export type QuemiraProposal = {
  id: string;
  kind: QuemiraProposalKind;
  title: string;
  rationale: string;
  targetClusterId?: string;
  targetNodeId?: string;
  suggestedValue?: string;
  createdLabel: string;
  state: QuemiraProposalState;
};

export type QuemiraAutomation = {
  id: string;
  name: string;
  description: string;
  cadence: string;
  pipeline: string;
  enabled: boolean;
  lastRunLabel: string;
  itemsProcessed: number;
};

export type QuemiraProfileTrack = 'explicit' | 'implicit';

export type QuemiraProfileItem = {
  id: string;
  track: QuemiraProfileTrack;
  label: string;
  evidence: string;
  /** 0..100 confidence / retention strength (for implicit half-life decay bar). */
  confidence: number;
  decayDaysLeft?: number;
  pinned?: boolean;
};

export type QuemiraConversationRef = {
  id: string;
  title: string;
  clusterId?: string;
  awaitingUser?: boolean;
  timeLabel: string;
};

export type QuemiraActivityEntry = {
  id: string;
  actor: 'user' | 'agent' | 'sync' | 'system';
  verb: string;
  targetTitle: string;
  targetNodeId?: string;
  targetClusterId?: string;
  timeLabel: string;
};

export type QuemiraSortKey = 'recent' | 'connections' | 'title';

export type ClusterGlyphKind = 'stack' | 'grid' | 'rings' | 'shelf';

/** Stable hash mapping a cluster id to one of 4 subtle cover tone buckets. */
export function clusterToneIndex(id: string): 0 | 1 | 2 | 3 {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return (hash % 4) as 0 | 1 | 2 | 3;
}

/** Deterministic geometric glyph chosen by cluster scale & membership shape. */
export function clusterGlyphKind(memberCount: number, toneIndex: number): ClusterGlyphKind {
  if (memberCount >= 7) return 'grid';
  if (memberCount >= 5) return 'stack';
  if (toneIndex % 2 === 0) return 'rings';
  return 'shelf';
}

export function sectionForNode(node: Pick<QuemiraNode, 'kind'>): 'raw' | 'objects' {
  return node.kind === 'source' ? 'raw' : 'objects';
}

/** Real 7-day daily totals summed across all clusters' `activity7d` arrays. */
export function aggregate7DayActivity(
  clusters: readonly Pick<QuemiraCluster, 'activity7d'>[],
): number[] {
  const days = [0, 0, 0, 0, 0, 0, 0];
  for (const cl of clusters) {
    for (let i = 0; i < 7; i += 1) {
      days[i] = (days[i] ?? 0) + (cl.activity7d[i] ?? 0);
    }
  }
  return days;
}

/** Count direct incoming + outgoing provenance connections for each node id. */
export function countConnectionsByNode(edges: readonly QuemiraEdge[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of edges) {
    counts.set(e.from, (counts.get(e.from) ?? 0) + 1);
    counts.set(e.to, (counts.get(e.to) ?? 0) + 1);
  }
  return counts;
}

export function filterAndSortNodes(
  nodes: readonly QuemiraNode[],
  options: {
    query?: string;
    kindFilter?: QuemiraNodeKind | 'all';
    sortBy?: QuemiraSortKey;
    connections?: Map<string, number>;
  } = {},
): QuemiraNode[] {
  const { query = '', kindFilter = 'all', sortBy = 'recent', connections } = options;
  const filtered = nodes.filter((node) => {
    if (kindFilter !== 'all' && node.kind !== kindFilter) return false;
    return nodeMatchesQuery(node, query);
  });

  return filtered.sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title);
    if (sortBy === 'connections') {
      const ca = connections?.get(a.id) ?? a.memoryCount ?? 0;
      const cb = connections?.get(b.id) ?? b.memoryCount ?? 0;
      if (cb !== ca) return cb - ca;
    }
    return b.epoch.localeCompare(a.epoch) || a.title.localeCompare(b.title);
  });
}

export function isValidGridSection(raw: string | null | undefined): raw is QuemiraGridSection {
  return (
    raw === 'start' ||
    raw === 'overview' ||
    raw === 'automations' ||
    raw === 'clusters' ||
    raw === 'raw' ||
    raw === 'objects' ||
    raw === 'profile' ||
    raw === 'sync'
  );
}
