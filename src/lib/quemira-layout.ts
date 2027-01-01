/**
 * Pure geometry, density-field iso-contouring (Marching Squares), screen-space
 * label collision culling, vertical relaxation, and epoch helpers for the
 * 10x Quemira Starfield.
 *
 * Zero DOM / React / storage dependencies — 100% unit-testable.
 */
import type { QuemiraCluster, QuemiraEdge, QuemiraNode, QuemiraRelation } from './quemira';

export type Point = { x: number; y: number };
export type Segment = { x1: number; y1: number; x2: number; y2: number };

export type SatelliteStar = {
  x: number;
  y: number;
  r: number;
  alpha: number;
  clusterId: string;
  /** Normalized emergence time [0..1] for Epoch timeline scrubbing. */
  birth: number;
};

export type Rect = { x: number; y: number; w: number; h: number };

export type RelationVisual = {
  stroke: string;
  dash: string | null;
  pulseColor: string;
  tagLabel: string;
};

export const RELATION_STYLE: Record<QuemiraRelation, RelationVisual> = {
  derived_from: {
    stroke: 'rgba(96, 165, 250, 0.88)',
    dash: null,
    pulseColor: '#bfdbfe',
    tagLabel: 'Memory → Source',
  },
  references: {
    stroke: 'rgba(129, 140, 248, 0.72)',
    dash: '4 3',
    pulseColor: '#c7d2fe',
    tagLabel: 'Ref → Source',
  },
  supports: {
    stroke: 'rgba(110, 231, 183, 0.76)',
    dash: null,
    pulseColor: '#a7f3d0',
    tagLabel: 'Supports',
  },
  challenges: {
    stroke: 'rgba(251, 191, 36, 0.8)',
    dash: '3 3',
    pulseColor: '#fde68a',
    tagLabel: 'Challenges',
  },
};

/* Deterministic PRNG (Mulberry32) so galaxy stars never jitter on re-render. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate organic companion micro-stars along cluster arms and between
 * connected nodes so the nebula reads like a real deep-sky star atlas.
 */
export function generateSatelliteStars(
  clusters: readonly QuemiraCluster[],
  nodes: readonly QuemiraNode[],
  edges: readonly QuemiraEdge[],
): SatelliteStar[] {
  const rand = seededRandom(9021042);
  const out: SatelliteStar[] = [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // Subtle curved spiral filaments around each cluster center
  for (const cl of clusters) {
    const count = 14;
    for (let i = 0; i < count; i += 1) {
      const arm = i % 2;
      const t = (i / count) * 0.92 + rand() * 0.08;
      const angle = arm * Math.PI + t * 2.4 + (rand() - 0.5) * 0.65;
      const dist = cl.radius * (0.14 + t * 0.72) + (rand() - 0.5) * 26;
      out.push({
        x: cl.center.x + Math.cos(angle) * dist,
        y: cl.center.y + Math.sin(angle) * dist * 0.86,
        r: 0.7 + rand() * 1.15,
        alpha: 0.18 + rand() * 0.32,
        clusterId: cl.id,
        birth: Math.min(1, 0.08 + rand() * 0.88),
      });
    }
  }

  // Faint bridge stars sprinkled along provenance edges (like star-stream filaments)
  for (const edge of edges) {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;
    const t = 0.25 + rand() * 0.5;
    const perpX = -(b.y - a.y);
    const perpY = b.x - a.x;
    const len = Math.hypot(perpX, perpY) || 1;
    const jitter = (rand() - 0.5) * 26;
    out.push({
      x: a.x + (b.x - a.x) * t + (perpX / len) * jitter,
      y: a.y + (b.y - a.y) * t + (perpY / len) * jitter,
      r: 0.6 + rand() * 0.75,
      alpha: 0.14 + rand() * 0.22,
      clusterId: a.clusterIds[0] ?? 'bridge',
      birth: Math.min(1, 0.18 + rand() * 0.78),
    });
  }

  return out;
}

export type DensityField = {
  minX: number;
  minY: number;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
  values: Float32Array;
  maxVal: number;
};

/**
 * Sample a smooth Gaussian metaball density scalar field over the galaxy world
 * coordinates. Used to paint organic nebula clouds and marching-squares contours.
 */
export function buildDensityField(
  nodes: readonly QuemiraNode[],
  clusters: readonly QuemiraCluster[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  cols = 156,
  rows = 98,
): DensityField {
  const cellW = (bounds.maxX - bounds.minX) / (cols - 1);
  const cellH = (bounds.maxY - bounds.minY) / (rows - 1);
  const values = new Float32Array(cols * rows);
  let maxVal = 0;

  for (let r = 0; r < rows; r += 1) {
    const wy = bounds.minY + r * cellH;
    for (let c = 0; c < cols; c += 1) {
      const wx = bounds.minX + c * cellW;
      let sum = 0;

      // Primary contribution from real nodes (shapes nebula accurately around data)
      for (const n of nodes) {
        const dx = wx - n.x;
        const dy = wy - n.y;
        const sigma = n.kind === 'source' ? 68 : 58;
        const w = n.kind === 'source' ? 1.12 : 0.92;
        const d2 = dx * dx + dy * dy;
        if (d2 < sigma * sigma * 9) {
          sum += w * Math.exp(-d2 / (2 * sigma * sigma));
        }
      }

      // Gentle foundational pull from cluster centers for smooth bridge contours
      for (const cl of clusters) {
        const dx = wx - cl.center.x;
        const dy = wy - cl.center.y;
        const sigma = cl.radius * 0.44;
        const d2 = dx * dx + dy * dy;
        if (d2 < sigma * sigma * 7) {
          sum += 0.42 * Math.exp(-d2 / (2 * sigma * sigma));
        }
      }

      values[r * cols + c] = sum;
      if (sum > maxVal) maxVal = sum;
    }
  }

  return { minX: bounds.minX, minY: bounds.minY, cellW, cellH, cols, rows, values, maxVal };
}

/**
 * Extract organic iso-contour line segments from a DensityField using
 * linear-interpolated Marching Squares.
 */
export function extractIsoContours(field: DensityField, threshold: number): Segment[] {
  const { cols, rows, values, minX, minY, cellW, cellH } = field;
  const segments: Segment[] = [];

  const interp = (a: number, b: number): number => {
    const diff = b - a;
    if (Math.abs(diff) < 1e-6) return 0.5;
    const t = (threshold - a) / diff;
    return t < 0 ? 0 : t > 1 ? 1 : t;
  };

  for (let r = 0; r < rows - 1; r += 1) {
    const y0 = minY + r * cellH;
    const y1 = y0 + cellH;
    for (let c = 0; c < cols - 1; c += 1) {
      const v0 = values[r * cols + c] ?? 0; // top-left
      const v1 = values[r * cols + c + 1] ?? 0; // top-right
      const v2 = values[(r + 1) * cols + c + 1] ?? 0; // bottom-right
      const v3 = values[(r + 1) * cols + c] ?? 0; // bottom-left

      let mask = 0;
      if (v0 >= threshold) mask |= 8;
      if (v1 >= threshold) mask |= 4;
      if (v2 >= threshold) mask |= 2;
      if (v3 >= threshold) mask |= 1;
      if (mask === 0 || mask === 15) continue;

      const x0 = minX + c * cellW;
      const x1 = x0 + cellW;
      const top = { x: x0 + interp(v0, v1) * cellW, y: y0 };
      const right = { x: x1, y: y0 + interp(v1, v2) * cellH };
      const bottom = { x: x0 + interp(v3, v2) * cellW, y: y1 };
      const left = { x: x0, y: y0 + interp(v0, v3) * cellH };

      const push = (p: Point, q: Point) => {
        segments.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
      };

      switch (mask) {
        case 1:
        case 14:
          push(left, bottom);
          break;
        case 2:
        case 13:
          push(bottom, right);
          break;
        case 3:
        case 12:
          push(left, right);
          break;
        case 4:
        case 11:
          push(top, right);
          break;
        case 5:
          push(left, top);
          push(bottom, right);
          break;
        case 6:
        case 9:
          push(top, bottom);
          break;
        case 7:
        case 8:
          push(left, top);
          break;
        case 10:
          push(left, bottom);
          push(top, right);
          break;
      }
    }
  }

  return segments;
}

export function rectsOverlap(a: Rect, b: Rect, pad = 4): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

/**
 * Greedy screen-space label collision culling: keeps higher-priority labels
 * and hides lower-priority overlapping idle text for Swiss-clean legibility.
 */
export function selectVisibleIdleLabels(
  candidates: { id: string; priority: number; rect: Rect }[],
  blockedRects: readonly Rect[],
): Set<string> {
  const placed: Rect[] = [...blockedRects];
  const visible = new Set<string>();
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);

  for (const item of sorted) {
    let collides = false;
    for (const box of placed) {
      if (rectsOverlap(item.rect, box, 6)) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      visible.add(item.id);
      placed.push(item.rect);
    }
  }

  return visible;
}

/**
 * Vertically relax stacked cobalt provenance badges on the same horizontal side
 * so 4–5 linked Source tags never overlap each other. Returns screen-space Y
 * offsets relative to each node's anchor.
 */
export function relaxTagYOffsets(
  tags: { id: string; screenY: number; height: number }[],
  gap = 8,
): Map<string, number> {
  const offsets = new Map<string, number>();
  if (tags.length === 0) return offsets;

  const sorted = [...tags].sort((a, b) => a.screenY - b.screenY);
  const adjustedY = sorted.map((t) => t.screenY);

  // Multiple quick relaxation passes preserve anchor fidelity while guaranteeing clearance.
  for (let pass = 0; pass < 6; pass += 1) {
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      const minDist = (prev.height + cur.height) / 2 + gap;
      const delta = adjustedY[i]! - adjustedY[i - 1]!;
      if (delta < minDist) {
        const push = (minDist - delta) / 2;
        adjustedY[i - 1] = adjustedY[i - 1]! - push;
        adjustedY[i] = adjustedY[i]! + push;
      }
    }
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i]!;
    offsets.set(item.id, adjustedY[i]! - item.screenY);
  }
  return offsets;
}

/** Map an epoch string (`2026-10`, `2026-11`, `2026-12` or ISO `YYYY-MM-DD`) to [0..1]. */
export function normalizeEpochDate(epoch: string): number {
  const clean = epoch.trim();
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (full) {
    const ts = Date.UTC(Number(full[1]), Number(full[2]) - 1, Number(full[3]));
    const start = Date.UTC(2026, 9, 1); // 2026-10-01
    const end = Date.UTC(2026, 11, 31); // 2026-12-31
    return Math.min(1, Math.max(0, (ts - start) / (end - start)));
  }
  if (clean.startsWith('2026-10')) return 0.16;
  if (clean.startsWith('2026-11')) return 0.5;
  if (clean.startsWith('2026-12')) return 0.9;
  return 1;
}

export function formatEpochLabel(progress: number): string {
  const start = Date.UTC(2026, 9, 1);
  const end = Date.UTC(2026, 11, 31);
  const ts = start + (end - start) * Math.min(1, Math.max(0, progress));
  const d = new Date(ts);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}
