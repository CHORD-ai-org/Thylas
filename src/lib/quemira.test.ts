import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  formatPrimaryTagSub,
  nodeMatchesLayer,
  nodeMatchesQuery,
  traceProvenance,
  type QuemiraEdge,
  type QuemiraNode,
} from './quemira';

const SAMPLE_NODES: QuemiraNode[] = [
  {
    id: 'm-1',
    kind: 'memory',
    title: 'Tern launch is on March 18.',
    summary: 'Confirmed launch milestone.',
    sourceLabel: 'plan.md',
    origin: 'agent',
    status: 'active',
    clusterIds: ['c-1'],
    x: 0,
    y: 0,
    epoch: '2026-12',
  },
  {
    id: 's-1',
    kind: 'source',
    title: 'plan.md',
    summary: 'Launch plan doc.',
    origin: 'import',
    status: 'active',
    clusterIds: ['c-1'],
    memoryCount: 4,
    x: 100,
    y: 80,
    epoch: '2026-12',
  },
  {
    id: 'd-1',
    kind: 'decision',
    title: 'Freeze protocol v3',
    summary: 'Adopted across Onda Lab.',
    sourceLabel: 'review.md',
    origin: 'user',
    status: 'active',
    clusterIds: ['c-1'],
    x: -100,
    y: -60,
    epoch: '2026-12',
  },
];

const SAMPLE_EDGES: QuemiraEdge[] = [
  { id: 'e-1', from: 'd-1', to: 'm-1', relation: 'supports' },
  { id: 'e-2', from: 'm-1', to: 's-1', relation: 'derived_from' },
];

describe('quemira pure helpers', () => {
  it('traces upstream sources and downstream dependents cleanly', () => {
    const trace = traceProvenance('m-1', SAMPLE_EDGES);
    expect([...trace.upstreamIds]).toEqual(['s-1']);
    expect([...trace.downstreamIds]).toEqual(['d-1']);
    expect(trace.highlightedEdgeIds.has('e-1')).toBe(true);
    expect(trace.highlightedEdgeIds.has('e-2')).toBe(true);

    const deep = traceProvenance('d-1', SAMPLE_EDGES);
    expect(deep.upstreamIds.has('m-1')).toBe(true);
    expect(deep.upstreamIds.has('s-1')).toBe(true);
  });

  it('filters nodes by layer and case-insensitive query', () => {
    expect(nodeMatchesLayer(SAMPLE_NODES[0]!, 'memory')).toBe(true);
    expect(nodeMatchesLayer(SAMPLE_NODES[1]!, 'source')).toBe(true);
    expect(nodeMatchesLayer(SAMPLE_NODES[2]!, 'object')).toBe(true);
    expect(nodeMatchesLayer(SAMPLE_NODES[0]!, 'source')).toBe(false);

    expect(nodeMatchesQuery(SAMPLE_NODES[0]!, 'plan.md')).toBe(true);
    expect(nodeMatchesQuery(SAMPLE_NODES[0]!, 'TERN')).toBe(true);
    expect(nodeMatchesQuery(SAMPLE_NODES[0]!, 'nonexistent')).toBe(false);
  });

  it('formats crisp provenance subtitles and clamps zoom bounds', () => {
    expect(formatPrimaryTagSub(SAMPLE_NODES[0]!)).toBe('Memory · Summary · plan.md');
    expect(formatPrimaryTagSub(SAMPLE_NODES[1]!)).toBe('4 memories');
    expect(clampZoom(0.1)).toBe(0.35);
    expect(clampZoom(9)).toBe(2.4);
  });
});
