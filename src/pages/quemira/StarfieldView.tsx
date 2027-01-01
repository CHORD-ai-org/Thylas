import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  NODE_KIND_LABEL,
  clampZoom,
  formatPrimaryTagSub,
  isObjectKind,
  nodeMatchesLayer,
  nodeMatchesQuery,
  traceProvenance,
  type QuemiraCluster,
  type QuemiraEdge,
  type QuemiraLayerFilter,
  type QuemiraNode,
} from '../../lib/quemira';
import {
  RELATION_STYLE,
  buildDensityField,
  extractIsoContours,
  formatEpochLabel,
  generateSatelliteStars,
  normalizeEpochDate,
  relaxTagYOffsets,
  seededRandom,
  selectVisibleIdleLabels,
  type Rect,
  type Segment,
} from '../../lib/quemira-layout';
import { addContextSource, newConversation, openConversation, setDock } from '../../state/chat';
import { pushToast } from '../../state/toast';
import { IconClose, IconSearch } from '../../components/icons';
import s from './quemira.module.css';

const WORLD_BOUNDS = { minX: -680, maxX: 680, minY: -410, maxY: 410 };
const NEBULA_PAD = 180;
const NEBULA_BOUNDS = {
  minX: WORLD_BOUNDS.minX - NEBULA_PAD,
  maxX: WORLD_BOUNDS.maxX + NEBULA_PAD,
  minY: WORLD_BOUNDS.minY - NEBULA_PAD,
  maxY: WORLD_BOUNDS.maxY + NEBULA_PAD,
};

const AMBIENT_DUST = (() => {
  const rand = seededRandom(20261231);
  const out: { x: number; y: number; r: number; a: number }[] = [];
  for (let i = 0; i < 280; i += 1) {
    out.push({
      x: (rand() - 0.5) * 2600,
      y: (rand() - 0.5) * 1650,
      r: 0.45 + rand() * 1.1,
      a: 0.06 + rand() * 0.22,
    });
  }
  return out;
})();

const LAYERS: { id: QuemiraLayerFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'memory', label: '记忆' },
  { id: 'source', label: '来源' },
  { id: 'object', label: '知识对象' },
];

type Camera = { x: number; y: number; zoom: number };

export type StarfieldViewProps = {
  clusters: QuemiraCluster[];
  initialNodes: QuemiraNode[];
  edges: QuemiraEdge[];
  initialFocusId?: string;
  onSwitchToGrid: (selectedNodeId?: string) => void;
};

export function StarfieldView({
  clusters,
  initialNodes,
  edges,
  initialFocusId = 'mem-launch-date',
  onSwitchToGrid,
}: StarfieldViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenNebulaRef = useRef<HTMLCanvasElement | null>(null);
  const contoursRef = useRef<{ level: number; segs: Segment[]; stroke: string }[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const animRef = useRef<number | null>(null);
  const pulsePhaseRef = useRef(0);

  const [nodes, setNodes] = useState<QuemiraNode[]>(initialNodes);
  const [size, setSize] = useState({ w: 1200, h: 760 });
  const [cam, setCam] = useState<Camera>({ x: 640, y: 390, zoom: 0.85 });
  const [query, setQuery] = useState('');
  const [layer, setLayer] = useState<QuemiraLayerFilter>('all');

  /* Chronological Epoch timeline scrubber (1.0 = show entire accumulated galaxy). */
  const [epochProgress, setEpochProgress] = useState(1);
  const [playingEpoch, setPlayingEpoch] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(initialFocusId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const nodeDragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const minimapDragRef = useRef(false);
  const camRef = useRef<Camera>(cam);
  camRef.current = cam;

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  /* Deterministic satellite companion stars forming organic galaxy arms. */
  const satellites = useMemo(
    () => generateSatelliteStars(clusters, initialNodes, edges),
    [clusters, initialNodes, edges],
  );

  /* Pre-compute organic Gaussian metaball nebula + 4 Marching-Squares contour layers ONCE. */
  useEffect(() => {
    const field = buildDensityField(nodes, clusters, NEBULA_BOUNDS, 132, 84);
    const ratios = [
      { r: 0.14, stroke: 'rgba(110, 126, 214, 0.09)' },
      { r: 0.27, stroke: 'rgba(124, 140, 228, 0.13)' },
      { r: 0.44, stroke: 'rgba(148, 162, 240, 0.15)' },
      { r: 0.64, stroke: 'rgba(176, 190, 252, 0.13)' },
    ];
    contoursRef.current = ratios.map(({ r, stroke }) => ({
      level: r,
      segs: extractIsoContours(field, field.maxVal * r),
      stroke,
    }));

    // Paint smooth soft nebula field onto cached offscreen canvas for 60fps blitting
    const off = document.createElement('canvas');
    off.width = field.cols;
    off.height = field.rows;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(field.cols, field.rows);
      for (let i = 0; i < field.values.length; i += 1) {
        const norm = Math.min(1, (field.values[i] ?? 0) / Math.max(0.001, field.maxVal));
        const p = i * 4;
        // Soft deep-indigo cosmic cloud tint with subtle luminance peak in cluster cores
        img.data[p] = Math.round(92 + norm * 54);
        img.data[p + 1] = Math.round(104 + norm * 48);
        img.data[p + 2] = Math.round(192 + norm * 42);
        img.data[p + 3] = Math.round(Math.pow(norm, 1.35) * 46);
      }
      octx.putImageData(img, 0, 0);
      offscreenNebulaRef.current = off;
    }
  }, [nodes, clusters]);

  /* Smooth damped camera tween helper. */
  const animateCamera = useCallback(
    (target: Camera, duration = 420) => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
      if (prefersReducedMotion || duration <= 0) {
        setCam(target);
        return;
      }
      const start = { ...camRef.current };
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setCam({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          zoom: start.zoom + (target.zoom - start.zoom) * eased,
        });
        if (p < 1) animRef.current = requestAnimationFrame(step);
        else animRef.current = null;
      };
      animRef.current = requestAnimationFrame(step);
    },
    [prefersReducedMotion],
  );

  const computeFitCamera = useCallback(
    (w: number, h: number, drawerReserve = 0): Camera => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const n of nodes) {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
      }
      const usableW = Math.max(360, w - drawerReserve);
      const spanX = Math.max(460, maxX - minX + 340);
      const spanY = Math.max(320, maxY - minY + 260);
      const nextZoom = clampZoom(Math.min(usableW / spanX, h / spanY) * 0.96);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      return {
        x: usableW / 2 - cx * nextZoom,
        y: h / 2 - cy * nextZoom,
        zoom: nextZoom,
      };
    },
    [nodes],
  );

  /* Initial viewport fit + ResizeObserver. */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSize({ w: rect.width, h: rect.height });
    setCam(computeFitCamera(rect.width, rect.height));

    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setSize({ w: r.width, h: r.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Epoch timeline playback timer. */
  useEffect(() => {
    if (!playingEpoch) return undefined;
    const id = window.setInterval(() => {
      setEpochProgress((prev) => {
        if (prev >= 1) {
          setPlayingEpoch(false);
          return 1;
        }
        return Math.min(1, prev + 0.018);
      });
    }, 90);
    return () => window.clearInterval(id);
  }, [playingEpoch]);

  /* Continuous subtle signal-pulse clock along active provenance edges. */
  useEffect(() => {
    if (prefersReducedMotion) return undefined;
    let raf = 0;
    const tick = (now: number) => {
      pulsePhaseRef.current = (now % 2400) / 2400;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [prefersReducedMotion]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const epochValues = useMemo(
    () => new Map(nodes.map((n) => [n.id, normalizeEpochDate(n.epoch)])),
    [nodes],
  );

  const visibleNodes = useMemo(
    () =>
      nodes.filter(
        (n) => nodeMatchesLayer(n, layer) && (epochValues.get(n.id) ?? 0) <= epochProgress + 0.001,
      ),
    [nodes, layer, epochValues, epochProgress],
  );
  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const queryMatchIds = useMemo(() => {
    if (!query.trim()) return null;
    return new Set(visibleNodes.filter((n) => nodeMatchesQuery(n, query)).map((n) => n.id));
  }, [visibleNodes, query]);

  const activeFocusId = hoveredId ?? selectedId;
  const trace = useMemo(
    () => (activeFocusId && visibleIds.has(activeFocusId) ? traceProvenance(activeFocusId, edges) : null),
    [activeFocusId, visibleIds, edges],
  );

  const selectedNode = selectedId ? (nodeMap.get(selectedId) ?? null) : null;
  const drawerTrace = useMemo(
    () => (selectedId ? traceProvenance(selectedId, edges) : null),
    [selectedId, edges],
  );

  /* Drawer-safe camera fly-to so the focused node & cobalt tag never sit behind the drawer. */
  const flyToNode = useCallback(
    (nodeId: string, openDrawer = true) => {
      const target = nodeMap.get(nodeId);
      if (!target) return;
      const nextZoom = Math.max(camRef.current.zoom, 1.0);
      const drawerReserve = openDrawer ? 356 : 0;
      const visualCenterX = (size.w - drawerReserve) / 2;
      setSelectedId(target.id);
      if (openDrawer) setDrawerOpen(true);
      animateCamera({
        x: visualCenterX - target.x * nextZoom,
        y: size.h / 2 - target.y * nextZoom,
        zoom: nextZoom,
      });
    },
    [nodeMap, size.w, size.h, animateCamera],
  );

  const flyToCluster = useCallback(
    (cl: QuemiraCluster) => {
      const nextZoom = clampZoom(Math.min(size.w / (cl.radius * 2.5), size.h / (cl.radius * 2.2)));
      animateCamera({
        x: size.w / 2 - cl.center.x * nextZoom,
        y: size.h / 2 - cl.center.y * nextZoom,
        zoom: nextZoom,
      });
    },
    [size.w, size.h, animateCamera],
  );

  /* Keyboard shortcuts: `/` search, `R` reset, `Space` play timeline, `Tab` hop lineage, `Esc` clear. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (e.key === '/' && !editing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (drawerOpen) setDrawerOpen(false);
        else if (query) setQuery('');
        else setSelectedId(null);
      } else if ((e.key === 'r' || e.key === 'R') && !editing && !e.metaKey && !e.ctrlKey) {
        animateCamera(computeFitCamera(size.w, size.h, drawerOpen ? 356 : 0));
      } else if (e.key === ' ' && !editing) {
        e.preventDefault();
        if (epochProgress >= 1) setEpochProgress(0.05);
        setPlayingEpoch((v) => !v);
      } else if (e.key === 'Tab' && !editing && trace && trace.highlightedNodeIds.size > 1) {
        e.preventDefault();
        const ring = [...trace.highlightedNodeIds];
        const idx = selectedId ? ring.indexOf(selectedId) : -1;
        const nextId = ring[(idx + 1) % ring.length];
        if (nextId) flyToNode(nextId, drawerOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, query, epochProgress, trace, selectedId, animateCamera, computeFitCamera, size.w, size.h, flyToNode]);

  /* High-DPR Canvas renderer: dust, offscreen density nebula, iso-contours, satellites, base edges. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(size.w * dpr));
    canvas.height = Math.max(1, Math.round(size.h * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);

      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      // 1. Ambient far-field cosmic dust
      for (const st of AMBIENT_DUST) {
        ctx.fillStyle = `rgba(218, 224, 255, ${st.a})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Organic Gaussian nebula cloud blitted from cached offscreen canvas
      const neb = offscreenNebulaRef.current;
      if (neb) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          neb,
          NEBULA_BOUNDS.minX,
          NEBULA_BOUNDS.minY,
          NEBULA_BOUNDS.maxX - NEBULA_BOUNDS.minX,
          NEBULA_BOUNDS.maxY - NEBULA_BOUNDS.minY,
        );
        ctx.restore();
      }

      // 3. Marching-Squares organic topographic contour rings
      for (const contour of contoursRef.current) {
        ctx.strokeStyle = contour.stroke;
        ctx.lineWidth = 0.9 / cam.zoom;
        ctx.beginPath();
        for (const seg of contour.segs) {
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
        }
        ctx.stroke();
      }

      // 4. Companion filament satellite micro-stars (synchronized to Epoch timeline!)
      for (const sat of satellites) {
        if (sat.birth > epochProgress) continue;
        ctx.fillStyle = `rgba(206, 218, 255, ${sat.alpha * (trace ? 0.42 : 0.95)})`;
        ctx.beginPath();
        ctx.arc(sat.x, sat.y, sat.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Faint ambient constellation links
      for (const e of edges) {
        if (trace?.highlightedEdgeIds.has(e.id)) continue;
        if (!visibleIds.has(e.from) || !visibleIds.has(e.to)) continue;
        const a = nodeMap.get(e.from);
        const b = nodeMap.get(e.to);
        if (!a || !b) continue;
        ctx.strokeStyle = trace ? 'rgba(148, 162, 224, 0.035)' : 'rgba(154, 168, 232, 0.12)';
        ctx.lineWidth = 0.8 / cam.zoom;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // 6. Animated provenance signal pulses gliding Source → Memory along active edges
      if (trace && !prefersReducedMotion) {
        const phase = pulsePhaseRef.current;
        for (const e of edges) {
          if (!trace.highlightedEdgeIds.has(e.id)) continue;
          if (!visibleIds.has(e.from) || !visibleIds.has(e.to)) continue;
          const a = nodeMap.get(e.from);
          const b = nodeMap.get(e.to);
          if (!a || !b) continue;
          // Flow from Source (`to`) toward Memory (`from`) to express derivation
          const px = b.x + (a.x - b.x) * phase;
          const py = b.y + (a.y - b.y) * phase;
          const style = RELATION_STYLE[e.relation];
          const glow = ctx.createRadialGradient(px, py, 0.5, px, py, 10 / cam.zoom);
          glow.addColorStop(0, style.pulseColor);
          glow.addColorStop(1, 'rgba(59, 130, 246, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, 10 / cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    renderFrame();
    if (!trace || prefersReducedMotion) return undefined;
    let raf = 0;
    const loop = () => {
      renderFrame();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [size, cam, satellites, visibleIds, edges, nodeMap, trace, epochProgress, prefersReducedMotion]);

  /* Pan / node-drag / minimap listeners */
  const onViewportMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: cam.x,
      origY: cam.y,
      moved: false,
    };
    setIsPanning(true);
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (nodeDragRef.current) {
        const d = nodeDragRef.current;
        const dx = (e.clientX - d.startX) / camRef.current.zoom;
        const dy = (e.clientY - d.startY) / camRef.current.zoom;
        if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
        setNodes((prev) =>
          prev.map((n) => (n.id === d.id ? { ...n, x: d.origX + dx, y: d.origY + dy } : n)),
        );
        return;
      }
      if (panDragRef.current) {
        const p = panDragRef.current;
        const dx = e.clientX - p.startX;
        const dy = e.clientY - p.startY;
        if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
        setCam((c) => ({ ...c, x: p.origX + dx, y: p.origY + dy }));
      }
    };
    const onUp = () => {
      minimapDragRef.current = false;
      if (nodeDragRef.current) {
        const { id, moved } = nodeDragRef.current;
        nodeDragRef.current = null;
        if (!moved) flyToNode(id, true);
      }
      if (panDragRef.current) {
        const moved = panDragRef.current.moved;
        panDragRef.current = null;
        setIsPanning(false);
        if (!moved) {
          setSelectedId(null);
          setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [flyToNode]);

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = clampZoom(cam.zoom * factor);
    const wx = (mx - cam.x) / cam.zoom;
    const wy = (my - cam.y) / cam.zoom;
    setCam({ x: mx - wx * nextZoom, y: my - wy * nextZoom, zoom: nextZoom });
  };

  /* Compute screen-space cobalt tag positions with elbow connectors + vertical relaxation. */
  const cobaltLayout = useMemo(() => {
    if (!trace || !activeFocusId) return null;
    const focusNode = nodeMap.get(activeFocusId);
    if (!focusNode) return null;

    const sx = (wx: number) => cam.x + wx * cam.zoom;
    const sy = (wy: number) => cam.y + wy * cam.zoom;

    const focusSX = sx(focusNode.x);
    const focusSY = sy(focusNode.y);
    const drawerRightEdge = drawerOpen ? size.w - 364 : size.w - 20;
    const focusFlipLeft = focusSX > drawerRightEdge * 0.56 || focusSX + 360 > drawerRightEdge;
    const focusMaxWidth = focusFlipLeft
      ? Math.max(220, Math.min(420, focusSX - 34))
      : Math.max(220, Math.min(420, drawerRightEdge - (focusSX + 26)));

    const focusTagRect: Rect = {
      x: focusFlipLeft ? focusSX - 18 - focusMaxWidth : focusSX + 18,
      y: focusSY - 18,
      w: focusMaxWidth,
      h: 34,
    };

    const leftLinked: { node: QuemiraNode; rel: QuemiraEdge['relation']; label: string; sx: number; sy: number }[] = [];
    const rightLinked: { node: QuemiraNode; rel: QuemiraEdge['relation']; label: string; sx: number; sy: number }[] = [];

    for (const id of [...trace.upstreamIds, ...trace.downstreamIds]) {
      const n = nodeMap.get(id);
      if (!n || !visibleIds.has(id)) continue;
      const edge = edges.find(
        (e) =>
          (e.from === activeFocusId && e.to === id) ||
          (e.to === activeFocusId && e.from === id) ||
          trace.highlightedEdgeIds.has(e.id) && (e.from === id || e.to === id),
      );
      const isUp = trace.upstreamIds.has(id);
      const rel: QuemiraEdge['relation'] = edge?.relation ?? (isUp ? 'derived_from' : 'references');
      const relLabel = isUp ? RELATION_STYLE[rel].tagLabel : 'Derived → Memory';
      const item = { node: n, rel, label: relLabel, sx: sx(n.x), sy: sy(n.y) };
      if (item.sx < focusSX || item.sx + 250 > drawerRightEdge) leftLinked.push(item);
      else rightLinked.push(item);
    }

    const leftOffsets = relaxTagYOffsets(
      leftLinked.map((it) => ({ id: it.node.id, screenY: it.sy, height: 34 })),
      10,
    );
    const rightOffsets = relaxTagYOffsets(
      rightLinked.map((it) => ({ id: it.node.id, screenY: it.sy, height: 34 })),
      10,
    );

    const linkedTags = [
      ...leftLinked.map((it) => ({
        ...it,
        side: 'left' as const,
        tagY: it.sy + (leftOffsets.get(it.node.id) ?? 0),
        tagX: it.sx - 18,
      })),
      ...rightLinked.map((it) => ({
        ...it,
        side: 'right' as const,
        tagY: it.sy + (rightOffsets.get(it.node.id) ?? 0),
        tagX: it.sx + 18,
      })),
    ];

    const blocked: Rect[] = [
      focusTagRect,
      ...linkedTags.map((t) => ({
        x: t.side === 'left' ? t.tagX - 220 : t.tagX,
        y: t.tagY - 18,
        w: 220,
        h: 36,
      })),
    ];
    if (drawerOpen) {
      blocked.push({ x: size.w - 356, y: 40, w: 356, h: size.h - 100 });
    }

    return { focusNode, focusSX, focusSY, focusFlipLeft, focusMaxWidth, linkedTags, blocked };
  }, [trace, activeFocusId, nodeMap, cam, drawerOpen, size, visibleIds, edges]);

  /* Greedy screen-space collision culling for Semantic Zoom idle labels. */
  const visibleIdleLabelIds = useMemo(() => {
    if (cam.zoom < 0.6) return new Set<string>();
    const blocked: Rect[] = [...(cobaltLayout?.blocked ?? [])];
    // Protect cluster watermark signposts so idle node labels never collide with them.
    for (const cl of clusters) {
      const wmx = cam.x + cl.center.x * cam.zoom;
      const wmy = cam.y + (cl.center.y - cl.radius * 0.62) * cam.zoom;
      const wmW = Math.max(120, cl.name.length * 14 + 36);
      blocked.push({ x: wmx - wmW / 2, y: wmy - 14, w: wmW, h: 28 });
    }
    const candidates: { id: string; priority: number; rect: Rect }[] = [];

    for (const n of visibleNodes) {
      if (activeFocusId === n.id) continue;
      if (trace?.highlightedNodeIds.has(n.id)) continue;
      const sx = cam.x + n.x * cam.zoom;
      const sy = cam.y + n.y * cam.zoom;
      if (sx < -60 || sx > size.w + 60 || sy < 40 || sy > size.h - 90) continue;
      const estW = Math.min(180, Math.max(88, n.title.length * 9 + 18));
      const below = n.y > 140;
      candidates.push({
        id: n.id,
        priority: n.kind === 'source' ? 30 : isObjectKind(n.kind) ? 20 : 10,
        rect: { x: sx - estW / 2, y: below ? sy + 8 : sy - 36, w: estW, h: 28 },
      });
    }

    return selectVisibleIdleLabels(candidates, blocked);
  }, [visibleNodes, clusters, activeFocusId, trace, cam, size, cobaltLayout]);

  /* Epoch histogram bars along the bottom dashed timeline. */
  const epochBars = useMemo(() => {
    const bins = new Array<number>(28).fill(0);
    for (const n of nodes) {
      const p = epochValues.get(n.id) ?? 0;
      const idx = Math.min(bins.length - 1, Math.floor(p * bins.length));
      bins[idx] = (bins[idx] ?? 0) + 1;
    }
    const peak = Math.max(1, ...bins);
    return bins.map((v, i) => ({
      pct: (i / (bins.length - 1)) * 100,
      h: v === 0 ? 0 : Math.max(3, Math.round((v / peak) * 14)),
    }));
  }, [nodes, epochValues]);

  const sendToChat = (node: QuemiraNode) => {
    const conv = newConversation();
    addContextSource(conv.id, {
      kind: 'note',
      name: node.title,
      detail: `Quemira ${NODE_KIND_LABEL[node.kind]} · ${node.sourceLabel ?? node.epoch}`,
    });
    openConversation(conv.id);
    setDock(true);
    pushToast({ message: `已将「${node.title.slice(0, 18)}」带入 Chat`, tone: 'ok' });
  };

  /* Minimap coordinate mapping */
  const mapW = 132;
  const mapH = 78;
  const mapSpanX = NEBULA_BOUNDS.maxX - NEBULA_BOUNDS.minX;
  const mapSpanY = NEBULA_BOUNDS.maxY - NEBULA_BOUNDS.minY;
  const toMapX = (wx: number) => ((wx - NEBULA_BOUNDS.minX) / mapSpanX) * mapW;
  const toMapY = (wy: number) => ((wy - NEBULA_BOUNDS.minY) / mapSpanY) * mapH;

  const vpW = size.w / cam.zoom;
  const vpH = size.h / cam.zoom;
  const vpLeftWorld = -cam.x / cam.zoom;
  const vpTopWorld = -cam.y / cam.zoom;

  const handleMinimapPoint = (e: ReactMouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const wx = NEBULA_BOUNDS.minX + rx * mapSpanX;
    const wy = NEBULA_BOUNDS.minY + ry * mapSpanY;
    setCam((c) => ({ ...c, x: size.w / 2 - wx * c.zoom, y: size.h / 2 - wy * c.zoom }));
  };

  const handleSearchEnter = () => {
    if (!queryMatchIds || queryMatchIds.size === 0) return;
    const first = [...queryMatchIds][0];
    if (first) flyToNode(first, true);
  };

  return (
    <div className={s.page} data-quemira-starfield>
      {/* Floating Top Chrome */}
      <div className={s.floatingTop}>
        <div className={s.chromeGroup}>
          <div className={s.brandPill}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
              <circle cx="8" cy="8" r="2" fill="#60a5fa" />
              <circle cx="3" cy="4" r="1.2" fill="#e5e7eb" />
              <circle cx="13" cy="11.5" r="1.2" fill="#e5e7eb" />
              <path d="M3.8 4.8L6.8 7M9.4 9l2.8 1.9" stroke="#93c5fd" strokeWidth="1" />
            </svg>
            <span className={s.brandName}>Quemira</span>
            <span className={s.coreTag}>GSC Core</span>
          </div>

          <div className={s.viewSwitch} role="tablist" aria-label="Quemira view mode">
            <button
              type="button"
              role="tab"
              aria-selected
              className={[s.viewBtn, s.viewBtnOn].join(' ')}
              data-quemira-view="starfield"
            >
              星空
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className={s.viewBtn}
              data-quemira-view="grid"
              onClick={() => onSwitchToGrid(selectedId ?? undefined)}
            >
              网格
            </button>
          </div>
        </div>

        <div className={s.chromeGroup}>
          <div className={s.searchWrap}>
            <span className={s.searchIcon}>
              <IconSearch size={12} />
            </span>
            <input
              ref={searchRef}
              type="search"
              className={s.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearchEnter();
              }}
              placeholder="搜索记忆或来源…  /"
              aria-label="Search Quemira starfield"
              data-quemira-search
            />
          </div>

          <div className={s.filterGroup} role="radiogroup" aria-label="Filter memory layer">
            {LAYERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={[s.filterBtn, layer === item.id ? s.filterBtnOn : ''].join(' ').trim()}
                data-quemira-layer={item.id}
                onClick={() => setLayer(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Cosmic Viewport */}
      <div
        ref={viewportRef}
        className={[s.viewport, isPanning ? s.viewportDragging : ''].join(' ').trim()}
        onMouseDown={onViewportMouseDown}
        onWheel={onWheel}
      >
        <canvas ref={canvasRef} className={s.canvas} />

        {/* Razor-Sharp SVG Provenance Lines & Elbow Leaders */}
        <svg className={s.overlaySvg} aria-hidden>
          <g transform={`translate(${cam.x}, ${cam.y}) scale(${cam.zoom})`}>
            {trace
              ? edges
                  .filter((e) => trace.highlightedEdgeIds.has(e.id))
                  .map((e) => {
                    const a = nodeMap.get(e.from);
                    const b = nodeMap.get(e.to);
                    if (!a || !b || !visibleIds.has(e.from) || !visibleIds.has(e.to)) return null;
                    const style = RELATION_STYLE[e.relation];
                    return (
                      <line
                        key={e.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={style.stroke}
                        strokeWidth={1.25 / cam.zoom}
                        strokeDasharray={style.dash ?? undefined}
                      />
                    );
                  })
              : null}
          </g>

          {/* Screen-space precision horizontal elbow leaders from star to relaxed cobalt tags */}
          {cobaltLayout ? (
            <>
              <line
                x1={cobaltLayout.focusSX}
                y1={cobaltLayout.focusSY}
                x2={cobaltLayout.focusFlipLeft ? cobaltLayout.focusSX - 18 : cobaltLayout.focusSX + 18}
                y2={cobaltLayout.focusSY}
                stroke="rgba(147, 197, 253, 0.85)"
                strokeWidth="1"
              />
              {cobaltLayout.linkedTags.map((t) => (
                <polyline
                  key={`el-${t.node.id}`}
                  points={`${t.sx},${t.sy} ${t.sx + (t.side === 'left' ? -8 : 8)},${t.tagY} ${t.tagX},${t.tagY}`}
                  fill="none"
                  stroke="rgba(96, 165, 250, 0.65)"
                  strokeWidth="1"
                />
              ))}
            </>
          ) : null}
        </svg>

        {/* Semantic Zoom Cluster Watermarks */}
        {clusters.map((cl) => {
          const sx = cam.x + cl.center.x * cam.zoom;
          const sy = cam.y + (cl.center.y - cl.radius * 0.62) * cam.zoom;
          return (
            <button
              key={cl.id}
              type="button"
              className={[s.clusterWatermark, trace ? s.clusterWatermarkDim : ''].join(' ').trim()}
              style={{ left: sx, top: sy }}
              onClick={(e) => {
                e.stopPropagation();
                flyToCluster(cl);
              }}
            >
              <span>{cl.name}</span>
              <span>·</span>
              <span>{visibleNodes.filter((n) => n.clusterIds.includes(cl.id)).length}</span>
            </button>
          );
        })}

        {/* Star Dots, Corner-Bracket Reticle & Collision-Culled Idle Labels */}
        {visibleNodes.map((node) => {
          const sx = cam.x + node.x * cam.zoom;
          const sy = cam.y + node.y * cam.zoom;
          const isFocus = activeFocusId === node.id;
          const isLinked =
            (trace?.upstreamIds.has(node.id) ?? false) ||
            (trace?.downstreamIds.has(node.id) ?? false);
          const isMatched = queryMatchIds ? queryMatchIds.has(node.id) : false;
          const isDim = queryMatchIds
            ? !isMatched
            : Boolean(trace && !trace.highlightedNodeIds.has(node.id));
          const showIdle = visibleIdleLabelIds.has(node.id);
          const below = node.y > 140;

          return (
            <div
              key={node.id}
              role="button"
              tabIndex={0}
              data-quemira-node={node.id}
              className={[
                s.nodeWrap,
                isFocus ? s.nodeFocus : isLinked ? s.nodeLinked : '',
                isDim ? s.nodeDim : '',
              ]
                .join(' ')
                .trim()}
              style={{ left: sx, top: sy }}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId((cur) => (cur === node.id ? null : cur))}
              onMouseDown={(e) => {
                e.stopPropagation();
                nodeDragRef.current = {
                  id: node.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: node.x,
                  origY: node.y,
                  moved: false,
                };
              }}
              onClick={(e) => {
                e.stopPropagation();
                flyToNode(node.id, true);
              }}
            >
              <div
                className={[
                  s.nodeDot,
                  node.kind === 'source' ? s.nodeDotSource : '',
                  isObjectKind(node.kind) ? s.nodeDotObject : '',
                  isFocus || isMatched ? s.nodeDotFocus : '',
                ]
                  .join(' ')
                  .trim()}
              />

              {isFocus ? (
                <div className={s.reticle} aria-hidden>
                  <span className={[s.reticleCorner, s.rcTL].join(' ')} />
                  <span className={[s.reticleCorner, s.rcTR].join(' ')} />
                  <span className={[s.reticleCorner, s.rcBL].join(' ')} />
                  <span className={[s.reticleCorner, s.rcBR].join(' ')} />
                </div>
              ) : null}

              {showIdle ? (
                <div
                  className={[s.idleLabel, below ? s.idleLabelBelow : s.idleLabelAbove].join(' ')}
                >
                  <span className={s.idleTitle}>{node.title}</span>
                  <span className={s.idleSub}>
                    {cam.zoom >= 1.1
                      ? `${formatPrimaryTagSub(node)} · ${node.epoch}`
                      : formatPrimaryTagSub(node)}
                  </span>
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Screen-Space Crisp Electric Cobalt Provenance Tag Overlay */}
        {cobaltLayout ? (
          <div className={s.cobaltLayer}>
            <div
              className={s.cobaltMainTag}
              data-quemira-cobalt-focus={cobaltLayout.focusNode.id}
              style={{
                left: cobaltLayout.focusFlipLeft ? undefined : cobaltLayout.focusSX + 18,
                right: cobaltLayout.focusFlipLeft ? size.w - (cobaltLayout.focusSX - 18) : undefined,
                top: cobaltLayout.focusSY,
                maxWidth: cobaltLayout.focusMaxWidth,
                transform: 'translateY(-50%)',
              }}
              onClick={(e) => {
                e.stopPropagation();
                flyToNode(cobaltLayout.focusNode.id, true);
              }}
            >
              <span className={s.cobaltMainTitle}>{cobaltLayout.focusNode.title}</span>
              <span className={s.cobaltMainMeta}>{formatPrimaryTagSub(cobaltLayout.focusNode)}</span>
            </div>

            {cobaltLayout.linkedTags.map((t) => (
              <div
                key={`tag-${t.node.id}`}
                className={s.cobaltSourceTag}
                data-rel={t.rel}
                style={{
                  left: t.side === 'right' ? t.tagX : undefined,
                  right: t.side === 'left' ? size.w - t.tagX : undefined,
                  top: t.tagY,
                  transform: 'translateY(-50%)',
                  textAlign: t.side === 'left' ? 'right' : 'left',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  flyToNode(t.node.id, true);
                }}
              >
                <span className={s.cobaltSourceName}>{t.node.title}</span>
                <span className={s.cobaltSourceRel}>{t.label}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Right Slide-Over Provenance Inspector Drawer */}
      {drawerOpen && selectedNode ? (
        <aside className={s.drawer} data-quemira-drawer>
          <div className={s.drawerHead}>
            <span className={s.drawerKindBadge}>{NODE_KIND_LABEL[selectedNode.kind]}</span>
            <button
              type="button"
              className={s.drawerClose}
              aria-label="Close inspector"
              onClick={() => setDrawerOpen(false)}
            >
              <IconClose size={13} />
            </button>
          </div>

          <div className={s.drawerScroll}>
            <h2 className={s.drawerTitle}>{selectedNode.title}</h2>
            <p className={s.drawerSummary}>{selectedNode.summary}</p>

            <div className={s.metaGrid}>
              <div className={s.metaCell}>
                <span className={s.metaKey}>Origin</span>
                <span className={s.metaVal}>{selectedNode.origin}</span>
              </div>
              <div className={s.metaCell}>
                <span className={s.metaKey}>Status</span>
                <span className={s.metaVal}>{selectedNode.status}</span>
              </div>
              <div className={s.metaCell}>
                <span className={s.metaKey}>Epoch</span>
                <span className={s.metaVal}>{selectedNode.epoch}</span>
              </div>
              <div className={s.metaCell}>
                <span className={s.metaKey}>Source</span>
                <span className={s.metaVal}>{selectedNode.sourceLabel ?? '—'}</span>
              </div>
            </div>

            {drawerTrace && drawerTrace.upstreamIds.size > 0 ? (
              <div className={s.lineageGroup}>
                <span className={s.lineageLabel}>Upstream Sources (Memory → Source)</span>
                {[...drawerTrace.upstreamIds].map((id) => {
                  const target = nodeMap.get(id);
                  if (!target) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={s.lineageRow}
                      onClick={() => flyToNode(id, true)}
                    >
                      <span className={s.lineageRowTitle}>{target.title}</span>
                      <span className={s.lineageRowRel}>{NODE_KIND_LABEL[target.kind]}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {drawerTrace && drawerTrace.downstreamIds.size > 0 ? (
              <div className={s.lineageGroup}>
                <span className={s.lineageLabel}>Referenced By</span>
                {[...drawerTrace.downstreamIds].map((id) => {
                  const target = nodeMap.get(id);
                  if (!target) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={s.lineageRow}
                      onClick={() => flyToNode(id, true)}
                    >
                      <span className={s.lineageRowTitle}>{target.title}</span>
                      <span className={s.lineageRowRel}>Jump →</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className={s.drawerFoot}>
            <button
              type="button"
              className={s.drawerBtnPrimary}
              onClick={() => sendToChat(selectedNode)}
            >
              带入 Chat 提问
            </button>
            <button
              type="button"
              className={s.drawerBtnGhost}
              onClick={() => onSwitchToGrid(selectedNode.id)}
            >
              在网格中打开
            </button>
          </div>
        </aside>
      ) : null}

      {/* Bottom Interactive Epoch Timeline Scrubber + Draggable Constellation Minimap */}
      <div className={s.bottomDock}>
        <div className={s.timelineBlock}>
          <div className={s.timelineTrackWrap}>
            <div className={s.timelineDashed} />
            <div className={s.timelineFill} style={{ width: `${epochProgress * 100}%` }} />
            <div className={s.timelineTicks} aria-hidden>
              {epochBars.map((bar, i) =>
                bar.h > 0 ? (
                  <span
                    key={i}
                    className={s.timelineTick}
                    style={{ left: `${bar.pct}%`, height: `${bar.h}px` }}
                  />
                ) : null,
              )}
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.005}
              value={epochProgress}
              aria-label="Epoch timeline scrubber"
              data-quemira-timeline
              className={s.timelineRange}
              onChange={(e) => {
                setPlayingEpoch(false);
                setEpochProgress(Number(e.target.value));
              }}
            />
          </div>

          <div className={s.timelineMetaRow}>
            <div className={s.statsStrip}>
              <button
                type="button"
                className={s.playBtn}
                data-quemira-timeline-play
                onClick={() => {
                  if (epochProgress >= 1) setEpochProgress(0.05);
                  setPlayingEpoch((v) => !v);
                }}
              >
                {playingEpoch ? '❚❚ 暂停' : '▶ 演化'}
              </button>
              <span className={s.datasetPill}>≤ {formatEpochLabel(epochProgress)}</span>
              <span>
                {visibleNodes.length}/{nodes.length} nodes
              </span>
              <span>{satellites.filter((sat) => sat.birth <= epochProgress).length} dust stars</span>
              <span>{clusters.length} clusters</span>
            </div>
          </div>
        </div>

        <div className={s.rightDock}>
          <div
            className={s.minimap}
            aria-label="Constellation minimap"
            onMouseDown={(e) => {
              minimapDragRef.current = true;
              handleMinimapPoint(e);
            }}
            onMouseMove={(e) => {
              if (minimapDragRef.current) handleMinimapPoint(e);
            }}
          >
            {visibleNodes.map((n) => (
              <span
                key={`mm-${n.id}`}
                className={[s.minimapDot, activeFocusId === n.id ? s.minimapDotFocus : '']
                  .join(' ')
                  .trim()}
                style={{ left: toMapX(n.x), top: toMapY(n.y) }}
              />
            ))}
            <div
              className={s.minimapViewport}
              style={{
                left: Math.max(0, toMapX(vpLeftWorld)),
                top: Math.max(0, toMapY(vpTopWorld)),
                width: Math.min(mapW, (vpW / mapSpanX) * mapW),
                height: Math.min(mapH, (vpH / mapSpanY) * mapH),
              }}
            />
          </div>

          <div className={s.zoomControls}>
            <button
              type="button"
              className={s.zoomBtn}
              aria-label="Zoom out"
              onClick={() =>
                animateCamera({ ...cam, zoom: clampZoom(cam.zoom * 0.82) }, 220)
              }
            >
              −
            </button>
            <span className={s.zoomReadout}>{Math.round(cam.zoom * 100)}%</span>
            <button
              type="button"
              className={s.zoomBtn}
              aria-label="Zoom in"
              onClick={() =>
                animateCamera({ ...cam, zoom: clampZoom(cam.zoom * 1.2) }, 220)
              }
            >
              +
            </button>
            <button
              type="button"
              className={s.zoomBtn}
              title="Reset view (R)"
              onClick={() => animateCamera(computeFitCamera(size.w, size.h, drawerOpen ? 356 : 0))}
            >
              适配
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
