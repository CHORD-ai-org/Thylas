import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findDanglingTargets } from '../../lib/notes-workbench';
import { outgoing } from '../../lib/markdown/backlinks';
import type { Note } from '../../data/types';
import s from './obsidianGraph.module.css';

type NodeKind = 'center' | 'outgoing' | 'incoming' | 'both' | 'dangling' | 'sibling';

type SimNode = {
  id: string;
  noteId: string | null;
  title: string;
  emoji?: string;
  kind: NodeKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
};

type SimEdge = {
  id: string;
  from: string;
  to: string;
  kind: 'outgoing' | 'incoming' | 'dangling' | 'peer';
};

export type ObsidianGraphProps = {
  note: Note;
  all: Note[];
  emojis: Record<string, string>;
  outgoingNotes: Note[];
  incomingNotes: Note[];
  showSiblings: boolean;
  onOpenNote: (id: string) => void;
  onCreateNote: (title: string) => void;
};

const NODE_COLOR: Record<NodeKind, string> = {
  center: '#34d399',
  outgoing: '#60a5fa',
  incoming: '#f59e0b',
  both: '#a78bfa',
  dangling: '#16181d',
  sibling: '#68707d',
};

const KIND_LABEL: Record<NodeKind, string> = {
  center: 'active',
  outgoing: 'link out',
  incoming: 'backlink',
  both: 'mutual',
  dangling: 'create',
  sibling: 'in scope',
};

const VIEW_W = 280;
const VIEW_H = 240;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2;

function scopeKey(n: Note): string {
  return n.scope === 'personal' ? 'personal' : `ws:${n.wsId ?? ''}`;
}

/**
 * Obsidian-style interactive local Knowledge Graph:
 * - Real spring-force physics (repulsion, spring edges, center gravity, damping)
 * - Direct manipulation: drag nodes with elastic neighbor pull, pan canvas, wheel zoom
 * - Hover spotlight: brightens hovered node + direct neighbors while dimming others
 * - Supports per-note emoji badges inside labels & hover pill
 */
export function ObsidianGraph({
  note,
  all,
  emojis,
  outgoingNotes,
  incomingNotes,
  showSiblings,
  onOpenNote,
  onCreateNote,
}: ObsidianGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const simRef = useRef<{ nodes: SimNode[]; edges: SimEdge[]; heat: number }>({
    nodes: [],
    edges: [],
    heat: 1,
  });
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [, setTick] = useState(0);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });

  /* Build graph topology (including peer-to-peer links inside the same scope!) */
  const topology = useMemo(() => {
    const scope = scopeKey(note);
    const outSet = new Set(outgoingNotes.map((n) => n.id));
    const inSet = new Set(incomingNotes.map((n) => n.id));
    const noteMap = new Map(all.map((n) => [n.id, n]));
    const dangling = findDanglingTargets(note, all).slice(0, 5);

    const nodeIds = new Set<string>([note.id]);
    const edges: SimEdge[] = [];
    const seenEdge = new Set<string>();
    const addEdge = (from: string, to: string, kind: SimEdge['kind']) => {
      const key = `${from}->${to}`;
      if (seenEdge.has(key) || from === to) return;
      seenEdge.add(key);
      edges.push({ id: key, from, to, kind });
    };

    for (const n of outgoingNotes) {
      nodeIds.add(n.id);
      addEdge(note.id, n.id, 'outgoing');
    }
    for (const n of incomingNotes) {
      nodeIds.add(n.id);
      addEdge(n.id, note.id, 'incoming');
    }

    const danglingNodes: Array<{ id: string; title: string }> = dangling.map((label) => ({
      id: `dangling:${label.toLowerCase()}`,
      title: label,
    }));
    for (const d of danglingNodes) {
      addEdge(note.id, d.id, 'dangling');
    }

    if (showSiblings) {
      for (const peer of all) {
        if (scopeKey(peer) === scope) {
          nodeIds.add(peer.id);
        }
      }
    }

    /* Discover real sibling-to-sibling wiki edges so constellations form naturally */
    const scopeNotes = all.filter((n) => nodeIds.has(n.id));
    for (const src of scopeNotes) {
      if (src.id === note.id) continue;
      for (const targetId of outgoing(src, all)) {
        if (nodeIds.has(targetId) && targetId !== note.id) {
          addEdge(src.id, targetId, 'peer');
        }
      }
    }

    const degreeMap = new Map<string, number>();
    for (const e of edges) {
      degreeMap.set(e.from, (degreeMap.get(e.from) ?? 0) + 1);
      degreeMap.set(e.to, (degreeMap.get(e.to) ?? 0) + 1);
    }

    const nodes: SimNode[] = [];
    const ids = [...nodeIds];
    const total = ids.length + danglingNodes.length;

    ids.forEach((id, i) => {
      const target = noteMap.get(id);
      if (!target) return;
      const isCenter = id === note.id;
      const kind: NodeKind = isCenter
        ? 'center'
        : outSet.has(id) && inSet.has(id)
          ? 'both'
          : outSet.has(id)
            ? 'outgoing'
            : inSet.has(id)
              ? 'incoming'
              : 'sibling';
      const angle = (2 * Math.PI * i) / Math.max(1, total) - Math.PI / 5;
      const radius = isCenter ? 0 : kind === 'sibling' ? 92 : 74;
      const em = emojis[id];
      nodes.push({
        id,
        noteId: id,
        title: target.title,
        ...(em ? { emoji: em } : {}),
        kind,
        x: CX + Math.cos(angle) * radius,
        y: CY + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        degree: degreeMap.get(id) ?? 0,
      });
    });

    danglingNodes.forEach((d, idx) => {
      const slot = ids.length + idx;
      const angle = (2 * Math.PI * slot) / Math.max(1, total) - Math.PI / 2;
      nodes.push({
        id: d.id,
        noteId: null,
        title: d.title,
        kind: 'dangling',
        x: CX + Math.cos(angle) * 76,
        y: CY + Math.sin(angle) * 76,
        vx: 0,
        vy: 0,
        degree: degreeMap.get(d.id) ?? 1,
      });
    });

    return { nodes, edges };
  }, [note, all, emojis, outgoingNotes, incomingNotes, showSiblings]);

  /* Sync topology into mutable simulation state while keeping warm coordinates where possible */
  useEffect(() => {
    const prevById = new Map(simRef.current.nodes.map((n) => [n.id, n]));
    simRef.current.nodes = topology.nodes.map((n) => {
      const prev = prevById.get(n.id);
      if (prev && n.kind !== 'center') {
        return { ...n, x: prev.x, y: prev.y, vx: prev.vx * 0.4, vy: prev.vy * 0.4 };
      }
      return { ...n };
    });
    simRef.current.edges = topology.edges;
    simRef.current.heat = 1;
    setTick((t) => t + 1);
  }, [topology]);

  /* Physics animation loop (auto-sleeps when kinetic energy cools down!) */
  useEffect(() => {
    let raf = 0;
    let active = true;

    const step = () => {
      if (!active) return;
      const sim = simRef.current;
      const { nodes, edges } = sim;
      if (sim.heat > 0.015 || dragRef.current) {
        const nodeMap = new Map(nodes.map((n) => [n.id, n]));
        const repulsion = 2900;
        const springLen = 88;
        const springK = 0.048;
        const gravityK = 0.014;
        const damping = 0.78;

        for (let i = 0; i < nodes.length; i += 1) {
          const a = nodes[i]!;
          for (let j = i + 1; j < nodes.length; j += 1) {
            const b = nodes[j]!;
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let distSq = dx * dx + dy * dy;
            if (distSq < 1) {
              dx = (Math.random() - 0.5) * 2;
              dy = (Math.random() - 0.5) * 2;
              distSq = 4;
            }
            const dist = Math.sqrt(distSq);
            const force = repulsion / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx -= fx * 0.14;
            a.vy -= fy * 0.14;
            b.vx += fx * 0.14;
            b.vy += fy * 0.14;
          }
        }

        for (const edge of edges) {
          const a = nodeMap.get(edge.from);
          const b = nodeMap.get(edge.to);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetLen = edge.kind === 'peer' ? springLen * 1.1 : springLen;
          const f = (dist - targetLen) * springK;
          const fx = (dx / dist) * f;
          const fy = (dy / dist) * f;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }

        for (const n of nodes) {
          if (dragRef.current?.nodeId === n.id) {
            n.vx = 0;
            n.vy = 0;
            continue;
          }
          const pull = n.kind === 'center' ? 0.065 : n.kind === 'sibling' ? 0.014 : gravityK;
          n.vx += (CX - n.x) * pull;
          n.vy += (CY - n.y) * pull;
          n.vx *= damping;
          n.vy *= damping;
          n.x += n.vx * Math.min(1, sim.heat + 0.35);
          n.y += n.vy * Math.min(1, sim.heat + 0.35);
          /* Keep non-center nodes outside center label zone */
          if (n.kind !== 'center') {
            const dx = n.x - CX;
            const dy = n.y - CY;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            if (dist < 62) {
              n.x = CX + (dx / dist) * 62;
              n.y = CY + (dy / dist) * 62;
            }
          }
        }

        if (!dragRef.current) {
          sim.heat *= 0.965;
        }
        setTick((t) => t + 1);
      }
      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  /* Convert client pointer deltas into SVG viewBox coordinates */
  const clientToSvgDelta = useCallback(
    (dx: number, dy: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return { sx: dx, sy: dy };
      return {
        sx: (dx * (VIEW_W / rect.width)) / camera.scale,
        sy: (dy * (VIEW_H / rect.height)) / camera.scale,
      };
    },
    [camera.scale],
  );

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current) {
      const drag = dragRef.current;
      const moveX = e.clientX - drag.startClientX;
      const moveY = e.clientY - drag.startClientY;
      if (Math.hypot(moveX, moveY) > 4) drag.moved = true;
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) {
        const vx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
        const vy = ((e.clientY - rect.top) / rect.height) * VIEW_H;
        const worldX = (vx - CX - camera.x) / camera.scale + CX;
        const worldY = (vy - CY - camera.y) / camera.scale + CY;
        const node = simRef.current.nodes.find((n) => n.id === drag.nodeId);
        if (node) {
          node.x = worldX;
          node.y = worldY;
          simRef.current.heat = 0.65;
          setTick((t) => t + 1);
        }
      }
      return;
    }

    if (panRef.current) {
      const { sx, sy } = clientToSvgDelta(
        e.clientX - panRef.current.startClientX,
        e.clientY - panRef.current.startClientY,
      );
      setCamera((c) => ({
        ...c,
        x: panRef.current!.origX + sx * c.scale,
        y: panRef.current!.origY + sy * c.scale,
      }));
    }
  };

  const onPointerUp = () => {
    if (dragRef.current) {
      const drag = dragRef.current;
      const node = simRef.current.nodes.find((n) => n.id === drag.nodeId);
      dragRef.current = null;
      setDragNodeId(null);
      if (node && !drag.moved && node.kind !== 'center') {
        if (node.noteId) onOpenNote(node.noteId);
        else onCreateNote(node.title);
      }
    }
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
    }
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    setCamera((c) => ({
      ...c,
      scale: Math.max(0.55, Math.min(2.4, Number((c.scale * factor).toFixed(2)))),
    }));
  };

  const resetView = () => {
    setCamera({ x: 0, y: 0, scale: 1 });
    simRef.current.heat = 1;
    setTick((t) => t + 1);
  };

  const { nodes, edges } = simRef.current;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  /* Hover spotlight set: hovered node + direct neighbors */
  const spotlightSet = useMemo(() => {
    if (!hoverId) return null;
    const set = new Set<string>([hoverId]);
    for (const e of edges) {
      if (e.from === hoverId) set.add(e.to);
      if (e.to === hoverId) set.add(e.from);
    }
    return set;
  }, [hoverId, edges]);

  const hoveredNode = hoverId ? nodeMap.get(hoverId) : undefined;

  return (
    <div className={s.card} data-note-graph>
      <svg
        ref={svgRef}
        className={[s.svg, expanded ? s.svgExpanded : '', panning ? s.svgPanning : '']
          .join(' ')
          .trim()}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        aria-label="Obsidian-style note link graph"
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget) return;
          panRef.current = {
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: camera.x,
            origY: camera.y,
          };
          setPanning(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <defs>
          <filter id="obsidian-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`translate(${CX + camera.x} ${CY + camera.y}) scale(${camera.scale}) translate(${-CX} ${-CY})`}>
          {/* Edges */}
          {edges.map((edge) => {
            const a = nodeMap.get(edge.from);
            const b = nodeMap.get(edge.to);
            if (!a || !b) return null;
            const lit = hoverId !== null && (edge.from === hoverId || edge.to === hoverId);
            const dimmed = hoverId !== null && !lit;
            const stroke =
              edge.kind === 'outgoing'
                ? '#60a5fa'
                : edge.kind === 'incoming'
                  ? '#f59e0b'
                  : edge.kind === 'dangling'
                    ? '#f59e0b'
                    : '#6b7280';
            return (
              <line
                key={edge.id}
                className={s.edgeLine}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={stroke}
                strokeOpacity={lit ? 0.92 : dimmed ? 0.08 : edge.kind === 'dangling' ? 0.45 : 0.34}
                strokeWidth={lit ? 1.65 : edge.kind === 'peer' ? 0.8 : 1.1}
                strokeDasharray={edge.kind === 'dangling' ? '3 3' : undefined}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isCenter = node.kind === 'center';
            const isHovered = hoverId === node.id;
            const dimmed = spotlightSet !== null && !spotlightSet.has(node.id);
            const baseR = isCenter ? 8 : Math.min(8.5, (node.kind === 'sibling' ? 4.8 : 5.8) + node.degree * 0.55);
            const r = isHovered ? baseR + 1.8 : baseR;
            const color = NODE_COLOR[node.kind];
            const label =
              node.title.length > 18 ? `${node.title.slice(0, 17)}…` : node.title;
            const showNodeLabel = showLabels && (camera.scale >= 0.72 || isCenter || isHovered || !dimmed);

            return (
              <g
                key={node.id}
                className={[s.nodeGroup, dragNodeId === node.id ? s.nodeGroupDragging : '']
                  .join(' ')
                  .trim()}
                opacity={dimmed ? 0.14 : 1}
                onPointerEnter={() => setHoverId(node.id)}
                onPointerLeave={() => setHoverId((cur) => (cur === node.id ? null : cur))}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragRef.current = {
                    nodeId: node.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    moved: false,
                  };
                  setDragNodeId(node.id);
                  svgRef.current?.setPointerCapture(e.pointerId);
                }}
              >
                {isCenter || isHovered ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r + 5.5}
                    fill={node.kind === 'dangling' ? 'rgba(245,158,11,0.12)' : `${color}22`}
                    stroke={node.kind === 'dangling' ? 'rgba(245,158,11,0.35)' : `${color}55`}
                    strokeWidth={0.9}
                  />
                ) : null}

                <circle
                  cx={node.x}
                  cy={node.y}
                  r={r}
                  fill={color}
                  stroke={
                    node.kind === 'dangling'
                      ? '#f59e0b'
                      : isHovered
                        ? '#ffffff'
                        : 'rgba(255,255,255,0.2)'
                  }
                  strokeWidth={node.kind === 'dangling' ? 1.2 : isHovered ? 1.1 : 0.8}
                  strokeDasharray={node.kind === 'dangling' ? '2 2' : undefined}
                  filter={isCenter || isHovered ? 'url(#obsidian-glow)' : undefined}
                />

                {showNodeLabel ? (
                  <text
                    x={node.x}
                    y={node.y + r + (isCenter ? 12 : 10)}
                    textAnchor="middle"
                    fontSize={isCenter || isHovered ? 9 : 7.8}
                    fontWeight={isCenter || isHovered ? 500 : 400}
                    fill={
                      isCenter || isHovered
                        ? '#f1f3f5'
                        : 'rgba(196, 200, 208, 0.72)'
                    }
                    fontFamily="var(--ui)"
                    style={{ pointerEvents: 'none' }}
                  >
                    {node.emoji ? `${node.emoji} ${label}` : label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Subtle top-left hint */}
      <span className={s.hintBadge}>Drag · Scroll</span>

      {/* Obsidian-style floating graph controls */}
      <div className={s.controls} role="toolbar" aria-label="Graph controls">
        <button
          type="button"
          className={[s.ctrlBtn, showLabels ? s.ctrlBtnOn : ''].join(' ').trim()}
          title={showLabels ? 'Hide labels' : 'Show labels'}
          aria-label="Toggle node labels"
          onClick={() => setShowLabels((v) => !v)}
        >
          Aa
        </button>
        <button
          type="button"
          className={s.ctrlBtn}
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => setCamera((c) => ({ ...c, scale: Math.min(2.4, +(c.scale * 1.2).toFixed(2)) }))}
        >
          +
        </button>
        <button
          type="button"
          className={s.ctrlBtn}
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => setCamera((c) => ({ ...c, scale: Math.max(0.55, +(c.scale * 0.84).toFixed(2)) }))}
        >
          −
        </button>
        <button
          type="button"
          className={s.ctrlBtn}
          title="Reset layout"
          aria-label="Reset graph layout"
          onClick={resetView}
          data-graph-reset
        >
          ⌖
        </button>
        <button
          type="button"
          className={[s.ctrlBtn, expanded ? s.ctrlBtnOn : ''].join(' ').trim()}
          title={expanded ? 'Compact view' : 'Expand graph'}
          aria-label="Toggle graph height"
          onClick={() => setExpanded((v) => !v)}
          data-graph-expand
        >
          ⤢
        </button>
      </div>

      {/* Hover spotlight detail pill */}
      {hoveredNode ? (
        <div className={s.hoverPill} data-graph-hover-pill>
          <span className={s.hoverTitle}>
            {hoveredNode.emoji ? <span>{hoveredNode.emoji}</span> : null}
            <span>{hoveredNode.title}</span>
          </span>
          <span className={s.hoverKind}>{KIND_LABEL[hoveredNode.kind]}</span>
        </div>
      ) : null}

      {/* Legend */}
      <div className={s.legend}>
        <span className={s.legendItem}>
          <span className={s.legendDot} style={{ background: '#34d399' }} />
          Active
        </span>
        <span className={s.legendItem}>
          <span className={s.legendDot} style={{ background: '#60a5fa' }} />
          Out
        </span>
        <span className={s.legendItem}>
          <span className={s.legendDot} style={{ background: '#f59e0b' }} />
          In
        </span>
        <span className={s.legendItem}>
          <span className={s.legendDot} style={{ background: '#a78bfa' }} />
          Mutual
        </span>
        <span className={s.legendItem}>
          <span className={[s.legendDot, s.legendDotMissing].join(' ')} />
          Missing
        </span>
        <span className={s.legendItem}>
          <span className={s.legendDot} style={{ background: '#68707d' }} />
          Scope
        </span>
      </div>
    </div>
  );
}
