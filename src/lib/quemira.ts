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
