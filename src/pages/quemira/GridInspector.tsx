import { useMemo } from 'react';
import {
  NODE_KIND_LABEL,
  traceProvenance,
  type QuemiraCluster,
  type QuemiraEdge,
  type QuemiraNode,
} from '../../lib/quemira';
import { IconClose } from '../../components/icons';
import s from './quemiraGrid.module.css';

export type GridInspectorProps = {
  node: QuemiraNode;
  nodes: readonly QuemiraNode[];
  edges: readonly QuemiraEdge[];
  clusters: readonly QuemiraCluster[];
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onOpenCluster: (clusterId: string) => void;
  onFocusInStarfield: (nodeId: string) => void;
  onSendToChat: (node: QuemiraNode) => void;
};

/**
 * Right slide-over Provenance Inspector (360px) shared by every Grid view.
 * Mirrors the electric-cobalt identity of the Starfield drawer.
 */
export function GridInspector({
  node,
  nodes,
  edges,
  clusters,
  onClose,
  onSelectNode,
  onOpenCluster,
  onFocusInStarfield,
  onSendToChat,
}: GridInspectorProps) {
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const trace = useMemo(() => traceProvenance(node.id, edges), [node.id, edges]);

  const upstream = useMemo(
    () =>
      Array.from(trace.upstreamIds)
        .map((id) => {
          const target = byId.get(id);
          if (!target) return null;
          const edge = edges.find((e) => e.from === node.id && e.to === id);
          return { node: target, relation: edge?.relation ?? 'derived_from' };
        })
        .filter((x): x is { node: QuemiraNode; relation: QuemiraEdge['relation'] } => x !== null),
    [trace.upstreamIds, byId, edges, node.id],
  );

  const downstream = useMemo(
    () =>
      Array.from(trace.downstreamIds)
        .map((id) => {
          const target = byId.get(id);
          if (!target) return null;
          const edge = edges.find((e) => e.from === id && e.to === node.id);
          return { node: target, relation: edge?.relation ?? 'references' };
        })
        .filter((x): x is { node: QuemiraNode; relation: QuemiraEdge['relation'] } => x !== null),
    [trace.downstreamIds, byId, edges, node.id],
  );

  const memberClusters = clusters.filter((cl) => node.clusterIds.includes(cl.id));

  return (
    <aside className={s.inspector} aria-label="Provenance inspector" data-quemira-inspector={node.id}>
      <div className={s.inspHead}>
        <span className={s.inspBadge}>{NODE_KIND_LABEL[node.kind]}</span>
        <button type="button" className={s.iconBtn} onClick={onClose} aria-label="Close inspector">
          <IconClose size={14} />
        </button>
      </div>

      <div className={s.inspScroll}>
        <h2 className={s.inspTitle}>{node.title}</h2>
        <p className={s.inspSummary}>{node.summary}</p>

        <div className={s.inspMetaGrid}>
          <div className={s.inspMetaCell}>
            <span className={s.inspMetaKey}>Origin</span>
            <span className={s.inspMetaVal}>{node.origin}</span>
          </div>
          <div className={s.inspMetaCell}>
            <span className={s.inspMetaKey}>Status</span>
            <span className={s.inspMetaVal}>{node.status}</span>
          </div>
          <div className={s.inspMetaCell}>
            <span className={s.inspMetaKey}>Epoch</span>
            <span className={s.inspMetaVal}>{node.epoch}</span>
          </div>
          <div className={s.inspMetaCell}>
            <span className={s.inspMetaKey}>
              {node.kind === 'source' ? 'Memories' : 'Links'}
            </span>
            <span className={s.inspMetaVal}>
              {node.kind === 'source'
                ? node.memoryCount ?? downstream.length
                : upstream.length + downstream.length}
            </span>
          </div>
        </div>

        {/* Upstream sources */}
        <div className={s.traceMini}>
          <span className={s.sectionKicker}>上游溯源 · UPSTREAM ({upstream.length})</span>
          {upstream.length === 0 ? (
            <span className={s.clusterMetaMono}>无更上游引用</span>
          ) : (
            upstream.map((item) => (
              <button
                key={item.node.id}
                type="button"
                className={s.traceBtn}
                onClick={() => onSelectNode(item.node.id)}
              >
                <span className={s.traceTitle}>{item.node.title}</span>
                <span className={s.traceRel}>{item.relation}</span>
              </button>
            ))
          )}
        </div>

        {/* Downstream dependents */}
        <div className={s.traceMini}>
          <span className={s.sectionKicker}>下游引用 · DOWNSTREAM ({downstream.length})</span>
          {downstream.length === 0 ? (
            <span className={s.clusterMetaMono}>暂无下游对象引用</span>
          ) : (
            downstream.map((item) => (
              <button
                key={item.node.id}
                type="button"
                className={s.traceBtn}
                onClick={() => onSelectNode(item.node.id)}
              >
                <span className={s.traceTitle}>{item.node.title}</span>
                <span className={s.traceRel}>{item.relation}</span>
              </button>
            ))
          )}
        </div>

        {/* Cluster memberships */}
        {memberClusters.length > 0 ? (
          <div className={s.traceMini}>
            <span className={s.sectionKicker}>所属关联组 · CLUSTERS</span>
            <div className={s.clusterChips}>
              {memberClusters.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  className={s.clusterChip}
                  onClick={() => onOpenCluster(cl.id)}
                >
                  {cl.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className={s.inspFoot}>
        <button
          type="button"
          className={s.btnPrimary}
          style={{ flex: 1 }}
          onClick={() => onFocusInStarfield(node.id)}
          data-quemira-focus-star
        >
          在星空中聚焦 ↗
        </button>
        <button
          type="button"
          className={s.btnGhost}
          onClick={() => onSendToChat(node)}
        >
          Chat
        </button>
      </div>
    </aside>
  );
}
