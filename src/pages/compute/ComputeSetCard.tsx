import { useMemo } from 'react';
import type { ComputeArchNode, ComputeSet } from '../../lib/compute-sets';
import { ComputeBrandIcon } from '../../components/ComputeBrandIcon';
import { IconBranch } from '../../components/icons';
import s from './computeSets.module.css';

export type ComputeSetCardProps = {
  set: ComputeSet;
  /** Number of total recorded instances for this set. */
  instCount: number;
  /** Number of currently running or queued instances for this set. */
  activeCount: number;
  /** Backend id -> backend type lookup (e.g. 'b-slurm' -> 'slurm'). */
  backendTypes: Map<string, string>;
  /** Optional AI semantic match reason displayed when searching. */
  matchReason?: string;
  onOpen: (set: ComputeSet) => void;
  onFork: (set: ComputeSet) => void;
};

const ORIGIN_LABEL: Record<ComputeSet['origin'], string> = {
  official: 'Official',
  community: 'Community',
  custom: 'MyBase',
};

const BACKEND_LABEL: Record<string, string> = {
  local: 'Local',
  ssh: 'SSH',
  slurm: 'Slurm',
  kubernetes: 'Kubernetes',
  ray: 'Ray',
  modal: 'Modal',
  'hf-jobs': 'HF Jobs',
  tinker: 'Tinker',
};

function shortNodeLabel(label: string): string {
  const clean = label.trim();
  if (clean.length <= 12) return clean;
  if (clean.toLowerCase().startsWith('comparability')) return 'Compare';
  // Prefer keeping meaningful two-word prefixes (e.g. "SSH GPU", "Multi-Seed")
  const plusPart = clean.split(/\s*\+\s*/)[0]?.trim();
  if (plusPart && clean.includes('+') && plusPart.length >= 3 && plusPart.length <= 12) {
    return plusPart;
  }
  const words = clean.split(/\s+/);
  if (words.length >= 2) {
    const firstTwo = `${words[0]} ${words[1]}`;
    if (firstTwo.length <= 12) return firstTwo;
  }
  const firstWord = words[0] ?? clean;
  if (firstWord.length >= 4 && firstWord.length <= 12) return firstWord;
  return `${clean.slice(0, 10).trimEnd()}…`;
}

function roleGlyphColor(role: ComputeArchNode['role'], origin: ComputeSet['origin']): string {
  if (role === 'compute') {
    if (origin === 'official') return '#34d399';
    if (origin === 'community') return '#f59e0b';
    return '#a78bfa';
  }
  if (role === 'gate') return '#60a5fa';
  if (role === 'output') return 'var(--ink-2)';
  return 'var(--ink-3)';
}

type PlacedNode = {
  node: ComputeArchNode;
  x: number;
  y: number;
  w: number;
  h: number;
};

function MiniTopologyDag({ set }: { set: ComputeSet }) {
  const layout = useMemo(() => {
    const vbW = 320;
    const vbH = 70;
    const padX = 10;
    const nodeH = 24;

    if (set.nodes.length === 0) {
      return { vbW, vbH, placed: [] as PlacedNode[], edges: [] as Array<{ id: string; d: string; x1: number; y1: number; x2: number; y2: number }> };
    }

    const maxCol = Math.max(1, ...set.nodes.map((n) => n.col));
    const colCount = maxCol + 1;
    const byCol = new Map<number, ComputeArchNode[]>();
    for (const node of set.nodes) {
      const bucket = byCol.get(node.col) ?? [];
      bucket.push(node);
      byCol.set(node.col, bucket);
    }

    const usableW = vbW - padX * 2;
    const gapX = colCount >= 4 ? 12 : colCount === 3 ? 16 : 24;
    const nodeW = Math.min(96, Math.max(66, (usableW - gapX * (colCount - 1)) / colCount));
    const totalW = colCount * nodeW + (colCount - 1) * gapX;
    const startX = (vbW - totalW) / 2;

    const placedMap = new Map<string, PlacedNode>();
    const placed: PlacedNode[] = [];

    for (let c = 0; c <= maxCol; c += 1) {
      const colNodes = (byCol.get(c) ?? []).slice().sort((a, b) => a.row - b.row);
      const count = colNodes.length;
      if (count === 0) continue;
      const gapY = count >= 3 ? 4 : 10;
      const totalH = count * nodeH + (count - 1) * gapY;
      const startY = (vbH - totalH) / 2;
      const x = startX + c * (nodeW + gapX);

      colNodes.forEach((node, idx) => {
        const y = startY + idx * (nodeH + gapY);
        const item: PlacedNode = { node, x, y, w: nodeW, h: nodeH };
        placedMap.set(node.id, item);
        placed.push(item);
      });
    }

    const edges = set.edges.flatMap((edge) => {
      const from = placedMap.get(edge.from);
      const to = placedMap.get(edge.to);
      if (!from || !to) return [];

      // Same-column vertical connector (rare, e.g. side-gate)
      if (Math.abs(from.x - to.x) < 1) {
        const x = from.x + from.w / 2;
        const y1 = from.y + from.h;
        const y2 = to.y;
        return [{ id: edge.id, d: `M ${x} ${y1} L ${x} ${y2}`, x1: x, y1, x2: x, y2 }];
      }

      const forward = to.x > from.x;
      const x1 = forward ? from.x + from.w : from.x;
      const y1 = from.y + from.h / 2;
      const x2 = forward ? to.x : to.x + to.w;
      const y2 = to.y + to.h / 2;
      const mx = (x1 + x2) / 2;
      const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
      return [{ id: edge.id, d, x1, y1, x2, y2 }];
    });

    return { vbW, vbH, placed, edges };
  }, [set.nodes, set.edges]);

  return (
    <svg
      className={s.dagSvg}
      viewBox={`0 0 ${layout.vbW} ${layout.vbH}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      {layout.edges.map((edge) => (
        <g key={edge.id}>
          <path className={s.dagEdge} d={edge.d} />
          <circle className={s.dagPort} cx={edge.x1} cy={edge.y1} r="1.5" />
          <circle className={s.dagPort} cx={edge.x2} cy={edge.y2} r="1.5" />
        </g>
      ))}
      {layout.placed.map(({ node, x, y, w, h }) => {
        const dotColor = roleGlyphColor(node.role, set.origin);
        const label = shortNodeLabel(node.label);
        return (
          <g key={node.id} transform={`translate(${x}, ${y})`}>
            <rect
              className={s.dagNodeRect}
              x="0"
              y="0"
              width={w}
              height={h}
              rx="6"
            />
            {node.role === 'input' ? (
              <circle
                cx="9"
                cy={h / 2}
                r="2.4"
                fill="none"
                stroke={dotColor}
                strokeWidth="1.2"
              />
            ) : node.role === 'gate' ? (
              <rect
                x="7"
                y={h / 2 - 2.3}
                width="4.6"
                height="4.6"
                rx="0.8"
                transform={`rotate(45 9.3 ${h / 2})`}
                fill={dotColor}
              />
            ) : (
              <circle cx="9" cy={h / 2} r="2.4" fill={dotColor} />
            )}
            <text
              className={s.dagNodeLabel}
              x="16.5"
              y={h / 2 + 3.1}
              fontSize="8.6"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SparkMicro() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 1.6 9.6 6.4 14.4 8 9.6 9.6 8 14.4 6.4 9.6 1.6 8 6.4 6.4 8 1.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ArrowUpRight() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5.2 10.8 10.8 5.2" />
      <path d="M6.4 5.2h4.4v4.4" />
    </svg>
  );
}

/**
 * Matte-obsidian architectural Compute Set card with a live mini-DAG blueprint
 * preview (driven straight from `set.nodes` & `set.edges`), authentic backend
 * brand logos (`ComputeBrandIcon`), crisp telemetry, and one-click Remix/Fork.
 */
export function ComputeSetCard({
  set,
  instCount,
  activeCount,
  backendTypes,
  matchReason,
  onOpen,
  onFork,
}: ComputeSetCardProps) {
  const brandKinds = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const id of set.boundBackendIds) {
      const kind = backendTypes.get(id);
      if (kind && !seen.has(kind)) {
        seen.add(kind);
        list.push(kind);
      }
    }
    for (const rec of set.recommendedBackends) {
      const normalized = rec.toLowerCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        list.push(normalized);
      }
    }
    return list;
  }, [set.boundBackendIds, set.recommendedBackends, backendTypes]);

  const visibleBrands = brandKinds.slice(0, 3);
  const extraBrands = Math.max(0, brandKinds.length - visibleBrands.length);
  const brandTooltip = brandKinds.map((k) => BACKEND_LABEL[k] ?? k).join(', ');
  const visibleTags = set.tags.slice(0, 3);

  return (
    <article
      className={s.setCard}
      data-origin={set.origin}
      data-compute-set-card={set.id}
    >
      {/* Top Blueprint Bay: real mini-DAG + quiet origin/author/version */}
      <div className={s.cardBay}>
        <div className={s.cardBayMeta}>
          <span className={s.originInline}>
            <span className={s.originDot} data-origin={set.origin} aria-hidden />
            <span className={s.originName}>{ORIGIN_LABEL[set.origin]}</span>
            <span className={s.metaDot} aria-hidden>·</span>
            <span className={s.authorText}>{set.author}</span>
          </span>
          <span className={s.versionMono}>{set.version}</span>
        </div>

        <div className={s.dagWrap}>
          <MiniTopologyDag set={set} />
        </div>
      </div>

      {/* Middle Identity Body */}
      <div className={s.setCardBody}>
        <div className={s.titleRow}>
          <button
            type="button"
            className={s.setCardTitle}
            onClick={() => onOpen(set)}
          >
            {set.name}
          </button>
          <span className={s.openArrow} aria-hidden>
            <ArrowUpRight />
          </span>
        </div>

        <p className={s.setCardSub}>{set.subtitle}</p>

        {matchReason ? (
          <span className={s.matchReason}>
            <SparkMicro />
            <span>{matchReason}</span>
          </span>
        ) : set.forkedFrom ? (
          <span className={s.forkLineage}>↳ forked from {set.forkedFrom.name}</span>
        ) : null}

        {visibleTags.length > 0 ? (
          <div className={s.cardTags} aria-label="Tags">
            {visibleTags.map((tag) => (
              <span key={tag} className={s.cardTagItem}>
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Bottom Backend Logos + Telemetry + Fork Action */}
      <div className={s.setCardFoot}>
        <div className={s.footLeft}>
          <div
            className={s.brandStrip}
            title={brandTooltip ? `Backends: ${brandTooltip}` : undefined}
            aria-label={brandTooltip ? `Backends: ${brandTooltip}` : undefined}
          >
            {visibleBrands.map((kind) => (
              <span key={kind} className={s.brandTile}>
                <ComputeBrandIcon kind={kind} size={12} />
              </span>
            ))}
            {extraBrands > 0 ? (
              <span className={s.brandMore}>+{extraBrands}</span>
            ) : null}
          </div>

          <span className={s.footDivider} aria-hidden />

          <span className={s.setStats}>
            {activeCount > 0 ? (
              <span className={s.liveStat}>
                <span className={s.liveDot} aria-hidden />
                {activeCount} live
              </span>
            ) : set.runsCount > 0 ? (
              <>
                {set.runsCount} runs
                <span className={s.statSep}>·</span>
                {set.successRatePct}%
              </>
            ) : instCount > 0 ? (
              <>{instCount} inst</>
            ) : (
              <>
                {set.nodes.length} nodes
                <span className={s.statSep}>·</span>
                new
              </>
            )}
          </span>
        </div>

        <button
          type="button"
          className={s.forkBtn}
          onClick={(e) => {
            e.stopPropagation();
            onFork(set);
          }}
          data-compute-fork={set.id}
        >
          <IconBranch size={12} />
          <span>{set.origin === 'custom' ? 'Duplicate' : 'Remix'}</span>
        </button>
      </div>
    </article>
  );
}
