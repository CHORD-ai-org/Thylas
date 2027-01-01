import { describe, expect, it } from 'vitest';
import {
  buildDensityField,
  extractIsoContours,
  formatEpochLabel,
  generateSatelliteStars,
  normalizeEpochDate,
  relaxTagYOffsets,
  selectVisibleIdleLabels,
} from './quemira-layout';
import type { QuemiraCluster, QuemiraEdge, QuemiraNode } from './quemira';

const TEST_CLUSTERS: QuemiraCluster[] = [
  {
    id: 'c-1',
    name: 'Launch',
    description: 'Launch cluster',
    center: { x: -160, y: 0 },
    radius: 200,
    tint: '108, 118, 206',
    activity7d: [1, 2, 3, 2, 4, 3, 2],
  },
  {
    id: 'c-2',
    name: 'Offline',
    description: 'Offline cluster',
    center: { x: 180, y: -40 },
    radius: 190,
    tint: '124, 108, 198',
    activity7d: [2, 1, 3, 4, 2, 3, 1],
  },
];

const TEST_NODES: QuemiraNode[] = [
  {
    id: 'n-1',
    kind: 'source',
    title: 'plan.md',
    summary: 'Plan doc',
    origin: 'user',
    status: 'active',
    clusterIds: ['c-1'],
    memoryCount: 4,
    x: -180,
    y: -10,
    epoch: '2026-11-12',
  },
  {
    id: 'n-2',
    kind: 'memory',
    title: 'Launch is on Jan 18',
    summary: 'Launch memo',
    sourceLabel: 'plan.md',
    origin: 'agent',
    status: 'active',
    clusterIds: ['c-1'],
    x: -110,
    y: 40,
    epoch: '2026-12-10',
  },
  {
    id: 'n-3',
    kind: 'source',
    title: 'offline.md',
    summary: 'Offline note',
    origin: 'import',
    status: 'active',
    clusterIds: ['c-2'],
    memoryCount: 3,
    x: 190,
    y: -50,
    epoch: '2026-10-20',
  },
];

const TEST_EDGES: QuemiraEdge[] = [
  { id: 'e-1', from: 'n-2', to: 'n-1', relation: 'derived_from' },
  { id: 'e-2', from: 'n-2', to: 'n-3', relation: 'references' },
];

describe('quemira-layout pure geometry engine', () => {
  it('builds a density field and extracts curved marching-squares contour segments', () => {
    const field = buildDensityField(
      TEST_NODES,
      TEST_CLUSTERS,
      { minX: -520, maxX: 520, minY: -360, maxY: 360 },
      64,
      42,
    );
    expect(field.maxVal).toBeGreaterThan(0.5);
    const segs = extractIsoContours(field, field.maxVal * 0.25);
    expect(segs.length).toBeGreaterThan(20);
  });

  it('generates deterministic satellite stars clustering smoothly across the galaxy', () => {
    const a = generateSatelliteStars(TEST_CLUSTERS, TEST_NODES, TEST_EDGES);
    const b = generateSatelliteStars(TEST_CLUSTERS, TEST_NODES, TEST_EDGES);
    expect(a.length).toBeGreaterThan(25);
    expect(a[0]).toEqual(b[0]);
  });

  it('culls lower-priority colliding idle labels and relaxes stacked cobalt tags', () => {
    const visible = selectVisibleIdleLabels(
      [
        { id: 'hi', priority: 10, rect: { x: 0, y: 0, w: 120, h: 28 } },
        { id: 'lo', priority: 2, rect: { x: 40, y: 10, w: 120, h: 28 } },
        { id: 'free', priority: 1, rect: { x: 300, y: 200, w: 120, h: 28 } },
      ],
      [],
    );
    expect(visible.has('hi')).toBe(true);
    expect(visible.has('lo')).toBe(false);
    expect(visible.has('free')).toBe(true);

    const offsets = relaxTagYOffsets(
      [
        { id: 'a', screenY: 100, height: 34 },
        { id: 'b', screenY: 104, height: 34 },
        { id: 'c', screenY: 108, height: 34 },
      ],
      8,
    );
    const ya = 100 + (offsets.get('a') ?? 0);
    const yb = 104 + (offsets.get('b') ?? 0);
    const yc = 108 + (offsets.get('c') ?? 0);
    expect(yb - ya).toBeGreaterThanOrEqual(41);
    expect(yc - yb).toBeGreaterThanOrEqual(41);
  });

  it('normalizes epoch dates cleanly for timeline scrubbing', () => {
    expect(normalizeEpochDate('2026-10-01')).toBeCloseTo(0, 3);
    expect(normalizeEpochDate('2026-12-31')).toBeCloseTo(1, 3);
    expect(normalizeEpochDate('2026-11-15')).toBeGreaterThan(0.4);
    expect(formatEpochLabel(0)).toBe('2026-10-01');
    expect(formatEpochLabel(1)).toBe('2026-12-31');
  });
});
