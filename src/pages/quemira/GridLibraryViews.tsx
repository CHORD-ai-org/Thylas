import { useMemo, useState } from 'react';
import {
  NODE_KIND_LABEL,
  countConnectionsByNode,
  filterAndSortNodes,
  type QuemiraEdge,
  type QuemiraNode,
  type QuemiraNodeKind,
  type QuemiraSortKey,
} from '../../lib/quemira';
import s from './quemiraGrid.module.css';

export type GridLibraryProps = {
  mode: 'raw' | 'objects';
  nodes: readonly QuemiraNode[];
  edges: readonly QuemiraEdge[];
  query: string;
  selectedNodeId?: string;
  layout: 'grid' | 'list';
  density: 'comfortable' | 'compact';
  onChangeLayout: (layout: 'grid' | 'list') => void;
  onChangeDensity: (density: 'comfortable' | 'compact') => void;
  onSelectNode: (nodeId: string) => void;
  onFocusInStarfield: (nodeId: string) => void;
};

const OBJECT_KINDS: readonly (QuemiraNodeKind | 'all')[] = [
  'all',
  'memory',
  'concept',
  'decision',
  'hypothesis',
  'methodology',
];

/**
 * Shared editorial catalog view for `原始材料` (Raw Sources) and
 * `知识台` (Structured Objects). Reading-first typography, kind filtering,
 * sort dropdown, Grid/List toggle, and Comfortable/Compact density.
 */
export function GridLibraryViews({
  mode,
  nodes,
  edges,
  query,
  selectedNodeId,
  layout,
  density,
  onChangeLayout,
  onChangeDensity,
  onSelectNode,
  onFocusInStarfield,
}: GridLibraryProps) {
  const [kindFilter, setKindFilter] = useState<QuemiraNodeKind | 'all'>('all');
  const [sortBy, setSortBy] = useState<QuemiraSortKey>('recent');

  const connections = useMemo(() => countConnectionsByNode(edges), [edges]);

  const baseNodes = useMemo(
    () =>
      mode === 'raw'
        ? nodes.filter((n) => n.kind === 'source')
        : nodes.filter((n) => n.kind !== 'source'),
    [nodes, mode],
  );

  const visibleNodes = useMemo(
    () =>
      filterAndSortNodes(baseNodes, {
        query,
        kindFilter: mode === 'raw' ? 'all' : kindFilter,
        sortBy,
        connections,
      }),
    [baseNodes, query, mode, kindFilter, sortBy, connections],
  );

  const kindCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of baseNodes) {
      map.set(n.kind, (map.get(n.kind) ?? 0) + 1);
    }
    return map;
  }, [baseNodes]);

  return (
    <div className={s.canvasInner} data-quemira-library={mode}>
      <header className={s.pageHead}>
        <div>
          <h1 className={s.pageTitle}>
            {mode === 'raw' ? '原始材料 · Raw' : '知识台 · Objects'}
          </h1>
          <p className={s.pageSub}>
            {mode === 'raw'
              ? '所有可溯源的一手文档、访谈记录与表结构快照，点击任意条目查看上游/下游引用链。'
              : '从原始材料中提炼的结构化认知单元：记忆、概念、决策、假说与方法论。'}
          </p>
        </div>

        <div className={s.headControls}>
          <select
            className={s.selectBtn}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as QuemiraSortKey)}
            aria-label="排序方式"
          >
            <option value="recent">按最近更新</option>
            <option value="connections">按关联最多</option>
            <option value="title">按标题</option>
          </select>

          <div className={s.seg} role="tablist" aria-label="Layout mode">
            <button
              type="button"
              role="tab"
              aria-selected={layout === 'grid'}
              className={[s.segBtn, layout === 'grid' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeLayout('grid')}
            >
              网格
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={layout === 'list'}
              className={[s.segBtn, layout === 'list' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeLayout('list')}
            >
              列表
            </button>
          </div>

          <div className={s.seg} role="tablist" aria-label="Density mode">
            <button
              type="button"
              role="tab"
              aria-selected={density === 'comfortable'}
              className={[s.segBtn, density === 'comfortable' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeDensity('comfortable')}
            >
              舒适
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={density === 'compact'}
              className={[s.segBtn, density === 'compact' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeDensity('compact')}
            >
              紧凑
            </button>
          </div>
        </div>
      </header>

      {/* Kind filter chips for Objects */}
      {mode === 'objects' ? (
        <div className={s.filterChips} role="group" aria-label="对象类型筛选">
          {OBJECT_KINDS.map((kind) => {
            const count = kind === 'all' ? baseNodes.length : kindCounts.get(kind) ?? 0;
            return (
              <button
                key={kind}
                type="button"
                className={[s.filterChip, kindFilter === kind ? s.filterChipOn : '']
                  .join(' ')
                  .trim()}
                onClick={() => setKindFilter(kind)}
              >
                <span>{kind === 'all' ? '全部' : NODE_KIND_LABEL[kind]}</span>
                <span style={{ opacity: 0.6, fontFamily: 'var(--mono)', fontSize: 10 }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {visibleNodes.length === 0 ? (
        <div className={s.emptyState}>没有匹配当前筛选条件的条目</div>
      ) : layout === 'grid' ? (
        <div className={s.libGrid}>
          {visibleNodes.map((node) => {
            const linkCount = connections.get(node.id) ?? 0;
            const selected = selectedNodeId === node.id;
            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                className={[
                  s.libCard,
                  density === 'compact' ? s.libCardCompact : '',
                  selected ? s.libCardSelected : '',
                ]
                  .join(' ')
                  .trim()}
                data-kind={node.kind}
                data-quemira-node-card={node.id}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
              >
                <div className={s.libCardHead}>
                  <span className={s.kindTag}>
                    {mode === 'raw' ? 'SOURCE' : NODE_KIND_LABEL[node.kind]}
                    {node.status === 'draft' ? ' · DRAFT' : ''}
                  </span>
                  <span className={s.clusterMetaMono}>{node.epoch}</span>
                </div>
                <span className={s.libCardTitle}>{node.title}</span>
                <span className={s.libCardSummary}>{node.summary}</span>
                <div className={s.libCardFoot}>
                  <span>
                    {mode === 'raw'
                      ? `${node.memoryCount ?? linkCount} 条关联记忆`
                      : `${node.sourceLabel ?? node.origin} · ${linkCount} ${linkCount === 1 ? 'link' : 'links'}`}
                  </span>
                  <button
                    type="button"
                    className={s.starJumpBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onFocusInStarfield(node.id);
                    }}
                  >
                    星空 ↗
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={s.libList}>
          {visibleNodes.map((node) => {
            const linkCount = connections.get(node.id) ?? 0;
            const selected = selectedNodeId === node.id;
            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                className={[
                  s.libListRow,
                  density === 'compact' ? s.libListRowCompact : '',
                  selected ? s.libListRowSelected : '',
                ]
                  .join(' ')
                  .trim()}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
              >
                <span className={s.kindTag}>
                  {mode === 'raw' ? 'SOURCE' : NODE_KIND_LABEL[node.kind]}
                </span>
                <span className={s.libCardTitle} style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {node.title}
                </span>
                <span className={s.libCardSummary} style={{ WebkitLineClamp: 1 }}>
                  {node.summary}
                </span>
                <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                  {node.kind === 'source'
                    ? `${node.memoryCount ?? linkCount} mem`
                    : `${linkCount} ${linkCount === 1 ? 'link' : 'links'}`}
                </span>
                <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                  {node.epoch}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
