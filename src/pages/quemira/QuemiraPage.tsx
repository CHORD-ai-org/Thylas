import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { NODE_KIND_LABEL, type QuemiraViewMode } from '../../lib/quemira';
import { QUEMIRA_CLUSTERS, QUEMIRA_EDGES, QUEMIRA_NODES } from '../../data/quemiraSeeds';
import { StarfieldView } from './StarfieldView';
import s from './quemira.module.css';

type GridSection = 'start' | 'overview' | 'automations' | 'clusters' | 'raw' | 'objects' | 'profile' | 'sync';

const GRID_SECTIONS: {
  group: string;
  items: { id: GridSection; label: string; count?: string }[];
}[] = [
  {
    group: '工作台',
    items: [
      { id: 'start', label: '开始' },
      { id: 'overview', label: '概览', count: '13' },
      { id: 'automations', label: '自动化', count: '5' },
    ],
  },
  {
    group: '信息库',
    items: [
      { id: 'clusters', label: 'Cluster' },
      { id: 'raw', label: '原始材料' },
      { id: 'objects', label: '知识台' },
    ],
  },
  {
    group: '系统',
    items: [
      { id: 'profile', label: '用户画像' },
      { id: 'sync', label: '同步与接入' },
    ],
  },
];

export function QuemiraPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view: QuemiraViewMode = searchParams.get('view') === 'grid' ? 'grid' : 'starfield';
  const focusNodeParam = searchParams.get('node') ?? undefined;
  const [gridSection, setGridSection] = useState<GridSection>('clusters');

  const setView = (next: QuemiraViewMode, nodeId?: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('view', next);
    if (nodeId) params.set('node', nodeId);
    setSearchParams(params, { replace: true });
  };

  if (view === 'starfield') {
    return (
      <StarfieldView
        clusters={QUEMIRA_CLUSTERS}
        initialNodes={QUEMIRA_NODES}
        edges={QUEMIRA_EDGES}
        initialFocusId={focusNodeParam ?? 'mem-launch-date'}
        onSwitchToGrid={(nodeId) => setView('grid', nodeId)}
      />
    );
  }

  /* Phase 2 Preview Skeleton for Grid View (mirrors the uploaded Chinese sidebar mockup). */
  const filteredNodes =
    gridSection === 'raw'
      ? QUEMIRA_NODES.filter((n) => n.kind === 'source')
      : gridSection === 'objects'
        ? QUEMIRA_NODES.filter((n) => n.kind !== 'source' && n.kind !== 'memory')
        : QUEMIRA_NODES;

  return (
    <div className={s.page} data-quemira-grid>
      <div className={s.floatingTop}>
        <div className={s.chromeGroup}>
          <div className={s.brandPill}>
            <span className={s.brandName}>Quemira</span>
            <span className={s.coreTag}>GSC Core</span>
          </div>
          <div className={s.viewSwitch} role="tablist" aria-label="Quemira view mode">
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className={s.viewBtn}
              data-quemira-view="starfield"
              onClick={() => setView('starfield')}
            >
              星空
            </button>
            <button
              type="button"
              role="tab"
              aria-selected
              className={[s.viewBtn, s.viewBtnOn].join(' ')}
              data-quemira-view="grid"
            >
              网格
            </button>
          </div>
        </div>
      </div>

      <div className={s.gridShell}>
        <aside className={s.gridSide}>
          {GRID_SECTIONS.map((g) => (
            <div key={g.group} className={s.gridGroup}>
              <div className={s.gridGroupHead}>{g.group}</div>
              {g.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={[
                    s.gridNavItem,
                    gridSection === item.id ? s.gridNavItemOn : '',
                  ]
                    .join(' ')
                    .trim()}
                  onClick={() => setGridSection(item.id)}
                >
                  <span>{item.label}</span>
                  {item.count ? (
                    <span className={item.id === 'overview' ? s.gridBadgePink : s.coreTag}>
                      {item.count}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ))}
        </aside>

        <main className={s.gridMain}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
              {gridSection === 'clusters'
                ? 'Cluster 关联组'
                : gridSection === 'raw'
                  ? '原始材料'
                  : gridSection === 'objects'
                    ? '知识台'
                    : 'Quemira 网格视图（Phase 2 预告骨架）'}
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
              点击任意条目可跳回星空视角并自动飞移聚焦其溯源链。
            </p>
          </div>

          <div className={s.gridCards}>
            {gridSection === 'clusters'
              ? QUEMIRA_CLUSTERS.map((cl) => (
                  <button
                    key={cl.id}
                    type="button"
                    className={s.gridCard}
                    onClick={() => {
                      const first = QUEMIRA_NODES.find((n) => n.clusterIds.includes(cl.id));
                      setView('starfield', first?.id);
                    }}
                  >
                    <span className={s.gridCardKind}>CLUSTER · {cl.activity7d.reduce((a, b) => a + b, 0)} events/7d</span>
                    <span className={s.gridCardTitle}>{cl.name}</span>
                    <span className={s.gridCardSub}>{cl.description}</span>
                  </button>
                ))
              : filteredNodes.slice(0, 12).map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    className={s.gridCard}
                    onClick={() => setView('starfield', node.id)}
                  >
                    <span className={s.gridCardKind}>
                      {NODE_KIND_LABEL[node.kind].toUpperCase()} · {node.epoch}
                    </span>
                    <span className={s.gridCardTitle}>{node.title}</span>
                    <span className={s.gridCardSub}>{node.summary}</span>
                  </button>
                ))}
          </div>
        </main>
      </div>
    </div>
  );
}
