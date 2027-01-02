import { useMemo, useState } from 'react';
import {
  NODE_KIND_LABEL,
  clusterGlyphKind,
  clusterToneIndex,
  type ClusterGlyphKind,
  type QuemiraActivityEntry,
  type QuemiraCluster,
  type QuemiraNode,
  type QuemiraProposal,
} from '../../lib/quemira';
import {
  addNodeToCluster,
  decideProposal,
  renameCluster,
} from '../../state/quemira';
import { pushToast } from '../../state/toast';
import { IconPlus } from '../../components/icons';
import s from './quemiraGrid.module.css';

/* ---- Minimalist 56px Geometric SVG Symbols (≤6 primitives, 1.2px stroke) ---- */

function ClusterGlyph({ kind }: { kind: ClusterGlyphKind | 'orbit' }) {
  const p = {
    width: 54,
    height: 54,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.15,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (kind === 'orbit') {
    return (
      <svg {...p} aria-hidden>
        <circle cx="12" cy="12" r="2.2" />
        <ellipse cx="12" cy="12" rx="8.5" ry="3.8" transform="rotate(-24 12 12)" opacity="0.78" />
        <circle cx="18.8" cy="8.8" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'stack') {
    return (
      <svg {...p} aria-hidden>
        <rect x="4" y="6" width="11" height="11" rx="2" />
        <rect x="9" y="9" width="11" height="11" rx="2" opacity="0.65" />
      </svg>
    );
  }
  if (kind === 'grid') {
    return (
      <svg {...p} aria-hidden>
        <rect x="4" y="4" width="6" height="6" rx="1.2" />
        <rect x="14" y="4" width="6" height="6" rx="1.2" opacity="0.7" />
        <rect x="4" y="14" width="6" height="6" rx="1.2" opacity="0.7" />
        <rect x="14" y="14" width="6" height="6" rx="1.2" opacity="0.45" />
      </svg>
    );
  }
  if (kind === 'rings') {
    return (
      <svg {...p} aria-hidden>
        <circle cx="9.5" cy="12" r="5.5" />
        <circle cx="14.5" cy="12" r="5.5" opacity="0.65" />
      </svg>
    );
  }
  return (
    <svg {...p} aria-hidden>
      <path d="M4 7.5h16" />
      <path d="M4 12h12" opacity="0.75" />
      <path d="M4 16.5h14" opacity="0.55" />
    </svg>
  );
}

const TONE_CLASSES = [s.tone0, s.tone1, s.tone2, s.tone3, s.tone4] as const;

const CLUSTER_VISUAL_BY_ID: Record<string, { tone: 0 | 1 | 2 | 3 | 4; glyph: ClusterGlyphKind | 'orbit' }> = {
  'cl-launch': { tone: 0, glyph: 'stack' },
  'cl-gsc': { tone: 3, glyph: 'orbit' },
  'cl-profile': { tone: 1, glyph: 'rings' },
  'cl-offline': { tone: 4, glyph: 'grid' },
  'cl-interviews': { tone: 2, glyph: 'shelf' },
};

export type GridClustersProps = {
  clusters: readonly QuemiraCluster[];
  nodes: readonly QuemiraNode[];
  proposals: readonly QuemiraProposal[];
  activity: readonly QuemiraActivityEntry[];
  query: string;
  selectedClusterId?: string;
  selectedNodeId?: string;
  clusterView: 'gallery' | 'wall';
  onChangeClusterView: (view: 'gallery' | 'wall') => void;
  onOpenCluster: (clusterId: string | undefined) => void;
  onSelectNode: (nodeId: string) => void;
  onFocusInStarfield: (nodeId?: string) => void;
};

export function GridClusterViews({
  clusters,
  nodes,
  proposals,
  activity,
  query,
  selectedClusterId,
  selectedNodeId,
  clusterView,
  onChangeClusterView,
  onOpenCluster,
  onSelectNode,
  onFocusInStarfield,
}: GridClustersProps) {
  const [sortBy, setSortBy] = useState<'active' | 'members' | 'name'>('active');
  const [memberSearch, setMemberSearch] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const membersByCluster = useMemo(() => {
    const map = new Map<string, QuemiraNode[]>();
    for (const cl of clusters) {
      map.set(
        cl.id,
        nodes.filter((n) => n.clusterIds.includes(cl.id)),
      );
    }
    return map;
  }, [clusters, nodes]);

  const pendingByCluster = useMemo(() => {
    const map = new Map<string, QuemiraProposal[]>();
    for (const p of proposals) {
      if (p.state !== 'pending' || !p.targetClusterId) continue;
      const list = map.get(p.targetClusterId) ?? [];
      list.push(p);
      map.set(p.targetClusterId, list);
    }
    return map;
  }, [proposals]);

  const openCluster = selectedClusterId
    ? clusters.find((cl) => cl.id === selectedClusterId)
    : undefined;

  const sortedClusters = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = clusters.filter(
      (cl) =>
        !q ||
        cl.name.toLowerCase().includes(q) ||
        cl.description.toLowerCase().includes(q),
    );
    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'members') {
        return (membersByCluster.get(b.id)?.length ?? 0) - (membersByCluster.get(a.id)?.length ?? 0);
      }
      const sumA = a.activity7d.reduce((acc, v) => acc + v, 0);
      const sumB = b.activity7d.reduce((acc, v) => acc + v, 0);
      return sumB - sumA;
    });
  }, [clusters, query, sortBy, membersByCluster]);

  /* ---- Open Shelf Detail View ---- */
  if (openCluster) {
    const members = membersByCluster.get(openCluster.id) ?? [];
    const clPending = pendingByCluster.get(openCluster.id) ?? [];
    const renameProp = clPending.find((p) => p.kind === 'rename_cluster');
    const clActivity = activity.filter((a) => a.targetClusterId === openCluster.id);
    const nonMembers = nodes.filter(
      (n) =>
        !n.clusterIds.includes(openCluster.id) &&
        (!memberSearch.trim() ||
          n.title.toLowerCase().includes(memberSearch.trim().toLowerCase())),
    );
    const totalEvents = openCluster.activity7d.reduce((a, b) => a + b, 0);

    return (
      <div className={s.canvasInner} data-quemira-cluster-detail={openCluster.id}>
        <div>
          <button
            type="button"
            className={s.backLink}
            onClick={() => onOpenCluster(undefined)}
          >
            ← 返回 Cluster 书架
          </button>
        </div>

        <header className={s.pageHead}>
          <div>
            {renaming ? (
              <form
                style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  renameCluster(openCluster.id, renameDraft);
                  setRenaming(false);
                  pushToast({ message: `已重命名为「${renameDraft.trim()}」`, tone: 'ok' });
                }}
              >
                <input
                  className={s.searchInput}
                  style={{ width: 260, paddingLeft: 10 }}
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                />
                <button type="submit" className={s.btnPrimary}>保存</button>
                <button type="button" className={s.btnGhost} onClick={() => setRenaming(false)}>取消</button>
              </form>
            ) : (
              <h1 className={s.pageTitle}>{openCluster.name}</h1>
            )}
            <p className={s.pageSub}>
              {openCluster.description} · {members.length} 成员 · 近 7 日 {totalEvents} 次动静
            </p>
          </div>

          <div className={s.headControls}>
            <button
              type="button"
              className={s.btnGhost}
              onClick={() => {
                setRenameDraft(openCluster.name);
                setRenaming(true);
              }}
            >
              重命名
            </button>
            <button
              type="button"
              className={s.btnPrimary}
              onClick={() => onFocusInStarfield(members[0]?.id)}
            >
              在星空中聚焦 ↗
            </button>
          </div>
        </header>

        {/* Semantic Name Proposal Banner (inline triage) */}
        {renameProp ? (
          <div className={s.proposalBanner} data-quemira-proposal-banner={renameProp.id}>
            <div className={s.proposalBannerBody}>
              <span className={s.proposalBannerTitle}>
                Agent 为这个书架想好了新语义名：{renameProp.suggestedValue}
              </span>
              <span className={s.proposalBannerSub}>{renameProp.rationale}</span>
            </div>
            <div className={s.headControls}>
              <button
                type="button"
                className={s.btnGhost}
                onClick={() => {
                  decideProposal(renameProp.id, 'dismissed');
                  pushToast({ message: '已忽略语义名提案', tone: 'plain' });
                }}
              >
                忽略
              </button>
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() => {
                  decideProposal(renameProp.id, 'accepted');
                  pushToast({ message: `已采纳新名称「${renameProp.suggestedValue}」`, tone: 'ok' });
                }}
                data-quemira-accept={renameProp.id}
              >
                ✓ 采纳
              </button>
            </div>
          </div>
        ) : null}

        {/* Members */}
        <section className={s.sectionBlock}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>书架成员 · MEMBERS ({members.length})</h2>
            <button
              type="button"
              className={s.btnGhost}
              onClick={() => setAddingMember((v) => !v)}
            >
              <IconPlus size={12} />
              <span>{addingMember ? '收起选择器' : '添加成员'}</span>
            </button>
          </div>

          {addingMember ? (
            <div className={s.captureCard} style={{ padding: 12 }}>
              <input
                className={s.searchInput}
                style={{ width: '100%', paddingLeft: 10, marginBottom: 10 }}
                placeholder="搜索尚未归入此 Cluster 的记忆或原始材料…"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
              />
              <div className={s.filterChips}>
                {nonMembers.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={s.filterChip}
                    onClick={() => {
                      addNodeToCluster(openCluster.id, item.id);
                      pushToast({ message: `已归入「${item.title.slice(0, 18)}」`, tone: 'ok' });
                    }}
                  >
                    + {item.title.slice(0, 26)}
                  </button>
                ))}
                {nonMembers.length === 0 ? (
                  <span className={s.clusterMetaMono}>所有匹配条目已在当前书架中</span>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className={s.libGrid}>
            {members.map((node) => (
              <button
                key={node.id}
                type="button"
                className={[
                  s.libCard,
                  selectedNodeId === node.id ? s.libCardSelected : '',
                ]
                  .join(' ')
                  .trim()}
                data-kind={node.kind}
                onClick={() => onSelectNode(node.id)}
              >
                <div className={s.libCardHead}>
                  <span className={s.kindTag}>{NODE_KIND_LABEL[node.kind]}</span>
                  <span className={s.clusterMetaMono}>{node.epoch}</span>
                </div>
                <span className={s.libCardTitle}>{node.title}</span>
                <span className={s.libCardSummary}>{node.summary}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Filing History Timeline */}
        <section className={s.sectionBlock}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>归块履历 · FILING HISTORY</h2>
            <span className={s.sectionCount}>{clActivity.length} 条记录</span>
          </div>
          {clActivity.length === 0 ? (
            <div className={s.emptyState}>近期暂无归块或提案变动</div>
          ) : (
            <div className={s.timelineList}>
              {clActivity.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={[s.timelineRow, idx === 0 ? s.timelineRowLatest : ''].join(' ').trim()}
                >
                  <span className={s.actorTag} data-actor={entry.actor}>
                    {entry.actor}
                  </span>
                  <span>
                    <span style={{ color: 'rgba(196, 204, 230, 0.7)' }}>{entry.verb} </span>
                    <strong style={{ color: '#f3f5fc', fontWeight: 500 }}>
                      {entry.targetTitle}
                    </strong>
                  </span>
                  <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                    {entry.timeLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  /* ---- Cluster Gallery / Shelf Wall Index ---- */
  return (
    <div className={s.canvasInner} data-quemira-clusters-view={clusterView}>
      <header className={s.pageHead}>
        <div>
          <h1 className={s.pageTitle}>Cluster 关联组</h1>
          <p className={s.pageSub}>
            每个关联组是一排长期演化的主题书架，聚合记忆、原始证据与语义命名提案。
          </p>
        </div>

        <div className={s.headControls}>
          <select
            className={s.selectBtn}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'active' | 'members' | 'name')}
            aria-label="排序方式"
          >
            <option value="active">按最近活跃</option>
            <option value="members">按成员数</option>
            <option value="name">按名称</option>
          </select>

          <div className={s.seg} role="tablist" aria-label="Cluster display mode">
            <button
              type="button"
              role="tab"
              aria-selected={clusterView === 'gallery'}
              className={[s.segBtn, clusterView === 'gallery' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeClusterView('gallery')}
              data-cluster-mode="gallery"
            >
              封面网格
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={clusterView === 'wall'}
              className={[s.segBtn, clusterView === 'wall' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => onChangeClusterView('wall')}
              data-cluster-mode="wall"
            >
              书脊墙
            </button>
          </div>
        </div>
      </header>

      {sortedClusters.length === 0 ? (
        <div className={s.emptyState}>未找到匹配的 Cluster</div>
      ) : clusterView === 'gallery' ? (
        <div className={s.clusterGrid}>
          {sortedClusters.map((cl) => {
            const members = membersByCluster.get(cl.id) ?? [];
            const pendingCount = pendingByCluster.get(cl.id)?.length ?? 0;
            const visual = CLUSTER_VISUAL_BY_ID[cl.id];
            const tone = visual?.tone ?? clusterToneIndex(cl.id);
            const glyph = visual?.glyph ?? clusterGlyphKind(members.length, tone);
            const maxAct = Math.max(1, ...cl.activity7d);
            const totalAct = cl.activity7d.reduce((a, b) => a + b, 0);

            return (
              <article
                key={cl.id}
                className={s.clusterCard}
                data-quemira-cluster-card={cl.id}
              >
                <div className={[s.clusterCover, TONE_CLASSES[tone]].join(' ')}>
                  {pendingCount > 0 ? (
                    <span className={s.coverProposalPill}>
                      <span className={s.pinkDot} />
                      <span>{pendingCount} 待裁决</span>
                    </span>
                  ) : null}

                  <ClusterGlyph kind={glyph} />

                  <div className={s.coverSparkBar} aria-hidden>
                    {cl.activity7d.map((val, i) => (
                      <span
                        key={i}
                        className={s.sparkCell}
                        style={{
                          height: `${Math.max(14, Math.round((val / maxAct) * 100))}%`,
                          opacity: val === 0 ? 0.2 : 0.48 + (val / maxAct) * 0.52,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className={s.clusterCardBody}>
                  <button
                    type="button"
                    className={s.cardStretchTitle}
                    onClick={() => onOpenCluster(cl.id)}
                  >
                    {cl.name}
                  </button>
                  <span className={s.clusterCardDesc}>{cl.description}</span>
                </div>

                <div className={s.clusterCardFoot} style={{ position: 'relative', zIndex: 2 }}>
                  <span className={s.clusterMetaMono}>
                    {members.length} 成员 · {totalAct} events/7d
                  </span>
                  <button
                    type="button"
                    className={s.starJumpBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onFocusInStarfield(members[0]?.id);
                    }}
                  >
                    星空 ↗
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className={s.shelfWall}>
          {sortedClusters.map((cl) => {
            const members = membersByCluster.get(cl.id) ?? [];
            const pendingCount = pendingByCluster.get(cl.id)?.length ?? 0;
            const visual = CLUSTER_VISUAL_BY_ID[cl.id];
            const tone = visual?.tone ?? clusterToneIndex(cl.id);
            const maxAct = Math.max(1, ...cl.activity7d);
            const totalAct = cl.activity7d.reduce((a, b) => a + b, 0);

            return (
              <div
                key={cl.id}
                className={s.shelfRow}
                style={{ position: 'relative' }}
              >
                <span
                  className={s.shelfSpine}
                  style={{
                    color: ['#60a5fa', '#34d399', '#f59e0b', '#a78bfa', '#38bdf8'][tone],
                  }}
                  aria-hidden
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <button
                    type="button"
                    className={s.cardStretchTitle}
                    style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    onClick={() => onOpenCluster(cl.id)}
                  >
                    {cl.name}
                  </button>
                  {pendingCount > 0 ? <span className={s.pinkDot} title={`${pendingCount} 条待裁决提案`} /> : null}
                </div>
                <span className={s.clusterCardDesc} style={{ WebkitLineClamp: 1 }}>
                  {cl.description}
                </span>
                <div className={s.shelfSpark} aria-hidden>
                  {cl.activity7d.map((val, i) => (
                    <span
                      key={i}
                      className={s.sparkCell}
                      style={{ height: `${Math.max(14, Math.round((val / maxAct) * 100))}%` }}
                    />
                  ))}
                </div>
                <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                  {members.length} · {totalAct}/7d
                </span>
                <button
                  type="button"
                  className={s.starJumpBtn}
                  style={{ position: 'relative', zIndex: 2 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onFocusInStarfield(members[0]?.id);
                  }}
                >
                  星空 ↗
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
