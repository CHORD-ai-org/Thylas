import { describe, expect, it } from 'vitest';
import {
  aggregate7DayActivity,
  clusterGlyphKind,
  clusterToneIndex,
  countConnectionsByNode,
  filterAndSortNodes,
  isValidGridSection,
  sectionForNode,
  type QuemiraEdge,
  type QuemiraNode,
} from './quemira';

const SAMPLE_NODES: QuemiraNode[] = [
  {
    id: 'src-1',
    kind: 'source',
    title: 'plan.md',
    summary: 'Launch notes',
    origin: 'user',
    status: 'active',
    clusterIds: ['cl-a'],
    memoryCount: 3,
    x: 0,
    y: 0,
    epoch: '2026-12-20',
  },
  {
    id: 'mem-1',
    kind: 'memory',
    title: 'Release date confirmed',
    summary: 'Internal beta on Jan 18',
    origin: 'agent',
    status: 'active',
    clusterIds: ['cl-a'],
    x: 10,
    y: 10,
    epoch: '2026-12-28',
  },
  {
    id: 'dec-1',
    kind: 'decision',
    title: 'Alpha gate rule',
    summary: 'Manual review required',
    origin: 'user',
    status: 'active',
    clusterIds: ['cl-a'],
    x: 20,
    y: 20,
    epoch: '2026-12-24',
  },
];

const SAMPLE_EDGES: QuemiraEdge[] = [
  { id: 'e1', from: 'mem-1', to: 'src-1', relation: 'derived_from' },
  { id: 'e2', from: 'dec-1', to: 'src-1', relation: 'references' },
];

describe('quemira grid helpers', () => {
  it('maps nodes deterministically to raw or objects section', () => {
    expect(sectionForNode(SAMPLE_NODES[0]!)).toBe('raw');
    expect(sectionForNode(SAMPLE_NODES[1]!)).toBe('objects');
    expect(sectionForNode(SAMPLE_NODES[2]!)).toBe('objects');
  });

  it('aggregates 7-day activity totals across clusters', () => {
    const totals = aggregate7DayActivity([
      { activity7d: [1, 2, 3, 4, 5, 6, 7] },
      { activity7d: [2, 0, 1, 1, 0, 2, 1] },
    ]);
    expect(totals).toEqual([3, 2, 4, 5, 5, 8, 8]);
  });

  it('counts connections and filters/sorts nodes accurately', () => {
    const counts = countConnectionsByNode(SAMPLE_EDGES);
    expect(counts.get('src-1')).toBe(2);
    expect(counts.get('mem-1')).toBe(1);

    const byConn = filterAndSortNodes(SAMPLE_NODES, { sortBy: 'connections', connections: counts });
    expect(byConn[0]?.id).toBe('src-1');

    const onlyDecisions = filterAndSortNodes(SAMPLE_NODES, { kindFilter: 'decision' });
    expect(onlyDecisions.map((n) => n.id)).toEqual(['dec-1']);
  });

  it('assigns deterministic cluster cover tones and glyph kinds', () => {
    const toneA = clusterToneIndex('cl-launch');
    expect(toneA).toBe(clusterToneIndex('cl-launch'));
    expect([0, 1, 2, 3]).toContain(toneA);
    expect(clusterGlyphKind(8, 0)).toBe('grid');
    expect(clusterGlyphKind(5, 1)).toBe('stack');
    expect(clusterGlyphKind(3, 0)).toBe('rings');
    expect(clusterGlyphKind(3, 1)).toBe('shelf');
  });

  it('validates grid section slugs', () => {
    expect(isValidGridSection('clusters')).toBe(true);
    expect(isValidGridSection('overview')).toBe(true);
    expect(isValidGridSection('unknown')).toBe(false);
  });
});
