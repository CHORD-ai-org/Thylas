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
  nodeMatchesLayer,
  nodeMatchesQuery,
  traceProvenance,
  type QuemiraCluster,
  type QuemiraEdge,
  type QuemiraLayerFilter,
  type QuemiraNode,
} from '../../lib/quemira';
import { addContextSource, newConversation, openConversation, setDock } from '../../state/chat';
import { pushToast } from '../../state/toast';
import { IconClose, IconSearch } from '../../components/icons';
import s from './quemira.module.css';

/* Deterministic PRNG for ambient cosmic dust stars so the sky never flickers. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type AmbientStar = { x: number; y: number; r: number; a: number };

const AMBIENT_STARS: AmbientStar[] = (() => {
  const rand = mulberry32(20261231);
  const out: AmbientStar[] = [];
  for (let i = 0; i < 240; i += 1) {
    out.push({
      x: (rand() - 0.5) * 2400,
      y: (rand() - 0.5) * 1500,
      r: 0.55 + rand() * 1.15,
      a: 0.08 + rand() * 0.24,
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
  const searchRef = useRef<HTMLInputElement>(null);

  const [nodes, setNodes] = useState<QuemiraNode[]>(initialNodes);
  const [size, setSize] = useState({ w: 1200, h: 760 });
  const [pan, setPan] = useState({ x: 640, y: 390 });
  const [zoom, setZoom] = useState(1.0);
  const [query, setQuery] = useState('');
  const [layer, setLayer] = useState<QuemiraLayerFilter>('all');

  /* Pre-focus the iconic hero memory (`mem-launch-date`) on first paint
     without opening the drawer, matching the serene visual reference. */
  const [selectedId, setSelectedId] = useState<string | null>(initialFocusId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const nodeDragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  const [isPanning, setIsPanning] = useState(false);

  const fitToViewport = useCallback(
    (w = size.w, h = size.h) => {
      if (nodes.length === 0) return;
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
      const spanX = Math.max(460, maxX - minX + 420);
      const spanY = Math.max(320, maxY - minY + 260);
      const nextZoom = clampZoom(Math.min(w / spanX, h / spanY) * 0.96);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      setZoom(nextZoom);
      setPan({ x: w / 2 - cx * nextZoom, y: h / 2 - cy * nextZoom });
    },
    [nodes, size.w, size.h],
  );

  /* Track viewport size and auto-fit on mount. */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSize({ w: rect.width, h: rect.height });
    fitToViewport(rect.width, rect.height);

    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setSize({ w: r.width, h: r.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Keyboard shortcuts: `/` focuses search, `Esc` clears selection, `R` resets camera. */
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
        fitToViewport();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, query, fitToViewport]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const visibleNodes = useMemo(
    () => nodes.filter((n) => nodeMatchesLayer(n, layer)),
    [nodes, layer],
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

  /* High-DPR Canvas renderer: dust stars, nebula contour halos, faint base links. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(size.w * dpr));
    canvas.height = Math.max(1, Math.round(size.h * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // 1. Subtle distant star dust
    for (const st of AMBIENT_STARS) {
      ctx.fillStyle = `rgba(218, 224, 255, ${st.a})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Organic multi-band cluster nebula contour halos
    for (const cl of clusters) {
      const grad = ctx.createRadialGradient(
        cl.center.x,
        cl.center.y,
        cl.radius * 0.08,
        cl.center.x,
        cl.center.y,
        cl.radius,
      );
      grad.addColorStop(0, `rgba(${cl.tint}, 0.13)`);
      grad.addColorStop(0.45, `rgba(${cl.tint}, 0.065)`);
      grad.addColorStop(0.75, `rgba(${cl.tint}, 0.025)`);
      grad.addColorStop(1, `rgba(${cl.tint}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cl.center.x, cl.center.y, cl.radius, 0, Math.PI * 2);
      ctx.fill();

      // Delicate topographic contour ring around each nebula core
      ctx.strokeStyle = `rgba(${cl.tint}, 0.075)`;
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.arc(cl.center.x, cl.center.y, cl.radius * 0.56, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Soft per-node aura glow (creates the galaxy ridge silhouette on zoom-out)
    for (const n of visibleNodes) {
      const r = n.kind === 'source' ? 54 : 44;
      const halo = ctx.createRadialGradient(n.x, n.y, 1, n.x, n.y, r);
      halo.addColorStop(0, 'rgba(130, 144, 226, 0.12)');
      halo.addColorStop(0.55, 'rgba(98, 108, 186, 0.045)');
      halo.addColorStop(1, 'rgba(98, 108, 186, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Faint non-highlighted constellation links
    for (const e of edges) {
      if (trace?.highlightedEdgeIds.has(e.id)) continue;
      if (!visibleIds.has(e.from) || !visibleIds.has(e.to)) continue;
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) continue;
      ctx.strokeStyle = trace ? 'rgba(140, 152, 210, 0.04)' : 'rgba(148, 160, 220, 0.11)';
      ctx.lineWidth = 0.85 / zoom;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.restore();
  }, [size, pan, zoom, clusters, visibleNodes, visibleIds, edges, nodeMap, trace]);

  /* Background pan gestures */
  const onViewportMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
    setIsPanning(true);
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (nodeDragRef.current) {
        const d = nodeDragRef.current;
        const dx = (e.clientX - d.startX) / zoom;
        const dy = (e.clientY - d.startY) / zoom;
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
        setPan({ x: p.origX + dx, y: p.origY + dy });
      }
    };
    const onUp = () => {
      if (nodeDragRef.current) {
        const { id, moved } = nodeDragRef.current;
        nodeDragRef.current = null;
        if (!moved) {
          setSelectedId(id);
          setDrawerOpen(true);
        }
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
  }, [zoom]);

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = clampZoom(zoom * factor);
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
  };

  const flyToNode = (nodeId: string) => {
    const target = nodeMap.get(nodeId);
    if (!target) return;
    const nextZoom = Math.max(zoom, 1.08);
    setSelectedId(target.id);
    setDrawerOpen(true);
    setZoom(nextZoom);
    setPan({
      x: size.w / 2 - target.x * nextZoom - 110,
      y: size.h / 2 - target.y * nextZoom,
    });
  };

  const handleSearchEnter = () => {
    if (!queryMatchIds || queryMatchIds.size === 0) return;
    const first = [...queryMatchIds][0];
    if (first) flyToNode(first);
  };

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

  const showIdleLabels = zoom >= 0.56;

  return (
    <div className={s.page} data-quemira-starfield>
      {/* Minimal Floating Top Chrome */}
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

        {/* Razor-sharp SVG highlighted provenance edges */}
        <svg className={s.overlaySvg} aria-hidden>
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {trace
              ? edges
                  .filter((e) => trace.highlightedEdgeIds.has(e.id))
                  .map((e) => {
                    const a = nodeMap.get(e.from);
                    const b = nodeMap.get(e.to);
                    if (!a || !b || !visibleIds.has(e.from) || !visibleIds.has(e.to)) return null;
                    return (
                      <line
                        key={e.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="rgba(96, 165, 250, 0.78)"
                        strokeWidth={1.15 / zoom}
                      />
                    );
                  })
              : null}
          </g>
        </svg>

        {/* Crisp HTML Star Dots & Electric Cobalt Provenance Tags */}
        <div
          className={s.worldLayer}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {visibleNodes.map((node) => {
            const isFocus = activeFocusId === node.id;
            const isUpstream = trace?.upstreamIds.has(node.id) ?? false;
            const isDownstream = trace?.downstreamIds.has(node.id) ?? false;
            const isMatched = queryMatchIds ? queryMatchIds.has(node.id) : false;
            const isDim = queryMatchIds
              ? !isMatched
              : Boolean(trace && !trace.highlightedNodeIds.has(node.id));
            const counterScale = Math.min(1.5, Math.max(0.72, 1 / zoom));
            const screenX = pan.x + node.x * zoom;
            const flipFocusLeft = screenX > size.w * 0.52;

            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                data-quemira-node={node.id}
                className={[
                  s.nodeWrap,
                  isFocus ? s.nodeFocus : isUpstream || isDownstream ? s.nodeLinked : '',
                  isDim ? s.nodeDim : '',
                ]
                  .join(' ')
                  .trim()}
                style={{ left: node.x, top: node.y }}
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
                  setSelectedId(node.id);
                  setDrawerOpen(true);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  flyToNode(node.id);
                }}
              >
                <div
                  className={[
                    s.nodeDot,
                    node.kind === 'source' ? s.nodeDotSource : '',
                    node.kind !== 'memory' && node.kind !== 'source' ? s.nodeDotObject : '',
                    isFocus || isMatched ? s.nodeDotFocus : '',
                  ]
                    .join(' ')
                    .trim()}
                />

                {isFocus ? (
                  <div
                    className={s.reticle}
                    style={{ transform: `translate(-50%, -50%) scale(${counterScale})` }}
                  />
                ) : null}

                {/* Focused Primary Cobalt Tag (auto-flips left on right half of viewport) */}
                {isFocus ? (
                  <div
                    className={[s.cobaltMainTag, flipFocusLeft ? s.cobaltMainTagLeft : '']
                      .join(' ')
                      .trim()}
                    style={{
                      transform: `translateY(-50%) scale(${counterScale})`,
                      transformOrigin: flipFocusLeft ? 'right center' : 'left center',
                    }}
                    data-quemira-cobalt-focus={node.id}
                  >
                    <span className={s.cobaltMainTitle}>{node.title}</span>
                    <span className={s.cobaltMainMeta}>{formatPrimaryTagSub(node)}</span>
                  </div>
                ) : isUpstream || isDownstream ? (
                  <div
                    className={[
                      s.cobaltSourceTag,
                      node.x < (activeFocusId ? (nodeMap.get(activeFocusId)?.x ?? 0) : 0)
                        ? s.cobaltSourceTagLeft
                        : '',
                    ]
                      .join(' ')
                      .trim()}
                    style={{
                      transform: `translateY(-50%) scale(${counterScale})`,
                      transformOrigin:
                        node.x < (activeFocusId ? (nodeMap.get(activeFocusId)?.x ?? 0) : 0)
                          ? 'right center'
                          : 'left center',
                    }}
                  >
                    <span className={s.cobaltSourceName}>{node.title}</span>
                    <span className={s.cobaltSourceRel}>
                      {isUpstream ? 'Memory → Source' : 'Derived → Memory'}
                    </span>
                  </div>
                ) : showIdleLabels ? (
                  <div
                    className={[s.idleLabel, node.y > 160 ? s.idleLabelBelow : ''].join(' ').trim()}
                    style={{
                      transform: `translateX(-50%) scale(${counterScale})`,
                      transformOrigin: node.y > 160 ? 'top center' : 'bottom center',
                    }}
                  >
                    <span className={s.idleTitle}>{node.title}</span>
                    <span className={s.idleSub}>{formatPrimaryTagSub(node)}</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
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
                      onClick={() => flyToNode(id)}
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
                      onClick={() => flyToNode(id)}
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

      {/* Bottom Dashed Baseline & Zoom Controls */}
      <div className={s.epochBaseline}>
        <div className={s.dashedRule} />
        <div className={s.bottomMetaRow}>
          <div className={s.statsStrip}>
            <span className={s.datasetPill}>Local preview · GSC Core</span>
            <span>{visibleNodes.length} nodes</span>
            <span>{edges.length} provenance links</span>
            <span>{clusters.length} clusters</span>
          </div>

          <div className={s.zoomControls}>
            <button
              type="button"
              className={s.zoomBtn}
              aria-label="Zoom out"
              onClick={() => setZoom((z) => clampZoom(z * 0.85))}
            >
              −
            </button>
            <span className={s.zoomReadout}>{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className={s.zoomBtn}
              aria-label="Zoom in"
              onClick={() => setZoom((z) => clampZoom(z * 1.18))}
            >
              +
            </button>
            <button
              type="button"
              className={s.zoomBtn}
              title="Reset view (R)"
              onClick={() => fitToViewport()}
            >
              适配
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
