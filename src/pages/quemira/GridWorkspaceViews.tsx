import { useMemo, useState } from 'react';
import {
  aggregate7DayActivity,
  type QuemiraActivityEntry,
  type QuemiraAutomation,
  type QuemiraCluster,
  type QuemiraNode,
  type QuemiraNodeKind,
  type QuemiraProfileItem,
  type QuemiraProposal,
} from '../../lib/quemira';
import {
  addExplicitProfileItem,
  captureQuickNote,
  decideProposal,
  dismissProfileItem,
  promoteProfileItem,
  runAutomationPreview,
  toggleAutomation,
} from '../../state/quemira';
import { pushToast } from '../../state/toast';
import s from './quemiraGrid.module.css';

const DAY_LABELS = ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', '昨天', '今天'];

const MCP_SNIPPET = `{
  "mcpServers": {
    "quemira-gsc-core": {
      "url": "http://127.0.0.1:4310/mcp",
      "mode": "read-write-with-approval"
    }
  }
}`;

export type GridWorkspaceViewProps = {
  section: 'start' | 'overview' | 'automations' | 'profile' | 'sync';
  clusters: readonly QuemiraCluster[];
  nodes: readonly QuemiraNode[];
  proposals: readonly QuemiraProposal[];
  automations: readonly QuemiraAutomation[];
  profileItems: readonly QuemiraProfileItem[];
  activity: readonly QuemiraActivityEntry[];
  onOpenCluster: (clusterId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onFocusInStarfield: (nodeId?: string) => void;
};

export function GridWorkspaceViews({
  section,
  clusters,
  nodes,
  proposals,
  automations,
  profileItems,
  activity,
  onOpenCluster,
  onSelectNode,
  onFocusInStarfield,
}: GridWorkspaceViewProps) {
  const [captureText, setCaptureText] = useState('');
  const [captureKind, setCaptureKind] = useState<QuemiraNodeKind>('memory');
  const [profileDraft, setProfileDraft] = useState('');
  const [mcpCopied, setMcpCopied] = useState(false);

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.state === 'pending'),
    [proposals],
  );
  const days7 = useMemo(() => aggregate7DayActivity(clusters), [clusters]);
  const maxDay = Math.max(1, ...days7);
  const total7d = days7.reduce((a, b) => a + b, 0);

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const created = captureQuickNote(captureText, captureKind);
    if (!created) return;
    setCaptureText('');
    pushToast({
      message: `已捕获为草稿：${created.title.slice(0, 20)}`,
      detail: '已同步至信息库与星空草稿层',
      tone: 'ok',
    });
    onSelectNode(created.id);
  };

  /* ---- 1. Start (快速捕获 + 待裁决队列 + 最近动态) ---- */
  if (section === 'start') {
    return (
      <div className={s.canvasInner} data-quemira-section="start">
        <header className={s.pageHead}>
          <div>
            <h1 className={s.pageTitle}>开始 · Light Up</h1>
            <p className={s.pageSub}>
              随手捕获原始想法或裁决 Agent 提案；所有新建内容默认处于 draft 状态，绝不静默篡改真值。
            </p>
          </div>
          <button
            type="button"
            className={s.btnGhost}
            onClick={() => onFocusInStarfield(undefined)}
          >
            打开星空全景 ↗
          </button>
        </header>

        <form className={s.captureCard} onSubmit={handleCapture}>
          <textarea
            className={s.captureTextarea}
            placeholder="记录一条记忆、一条设计决策或一份待索引的原始材料…（Ctrl+Enter 提交）"
            value={captureText}
            onChange={(e) => setCaptureText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleCapture(e);
              }
            }}
            data-quemira-capture-input
          />
          <div className={s.captureFoot}>
            <div className={s.seg} role="group" aria-label="Capture type">
              {(['memory', 'decision', 'source'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={[s.segBtn, captureKind === k ? s.segBtnOn : ''].join(' ').trim()}
                  onClick={() => setCaptureKind(k)}
                >
                  {k === 'memory' ? '记忆' : k === 'decision' ? '决策' : '原始材料'}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className={s.btnPrimary}
              disabled={!captureText.trim()}
              data-quemira-capture-submit
            >
              捕获为草稿
            </button>
          </div>
        </form>

        <section className={s.sectionBlock}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>待裁决提案 · PENDING TRIAGE</h2>
            <span className={s.sectionCount}>{pendingProposals.length} 项待确认</span>
          </div>
          {pendingProposals.length === 0 ? (
            <div className={s.emptyState}>全部提案已处理完毕 · 当前认知库保持冷静一致。</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {pendingProposals.map((prop) => (
                <div key={prop.id} className={s.proposalCard}>
                  <div className={s.proposalBannerBody} style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={s.pinkDot} />
                      <span style={{ fontSize: 13.5, fontWeight: 550, color: '#f3f5fc' }}>
                        {prop.title}
                      </span>
                      <span className={s.clusterMetaMono}>{prop.createdLabel}</span>
                    </div>
                    <span className={s.pageSub} style={{ marginTop: 2 }}>
                      {prop.rationale}
                    </span>
                  </div>
                  <div className={s.headControls}>
                    <button
                      type="button"
                      className={s.btnGhost}
                      onClick={() => {
                        decideProposal(prop.id, 'dismissed');
                        pushToast({ message: '已忽略提案', tone: 'plain' });
                      }}
                    >
                      忽略
                    </button>
                    <button
                      type="button"
                      className={s.btnPrimary}
                      onClick={() => {
                        decideProposal(prop.id, 'accepted');
                        pushToast({ message: '已采纳提案并更新本地视图', tone: 'ok' });
                      }}
                    >
                      ✓ 采纳
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={s.sectionBlock}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>最近动态 · RECENT ACTIVITY</h2>
          </div>
          <div className={s.timelineList}>
            {activity.slice(0, 5).map((entry, idx) => (
              <div
                key={entry.id}
                className={[s.timelineRow, idx === 0 ? s.timelineRowLatest : ''].join(' ').trim()}
              >
                <span className={s.actorTag} data-actor={entry.actor}>
                  {entry.actor}
                </span>
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ color: 'rgba(196, 204, 230, 0.7)' }}>{entry.verb} </span>
                  <button
                    type="button"
                    style={{
                      border: 0,
                      background: 'transparent',
                      padding: 0,
                      color: '#f3f5fc',
                      fontWeight: 500,
                      cursor: entry.targetNodeId || entry.targetClusterId ? 'pointer' : 'default',
                    }}
                    onClick={() => {
                      if (entry.targetNodeId) onSelectNode(entry.targetNodeId);
                      else if (entry.targetClusterId) onOpenCluster(entry.targetClusterId);
                    }}
                  >
                    {entry.targetTitle}
                  </button>
                </span>
                <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                  {entry.timeLabel}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* ---- 2. Overview (KPI + 7日柱状图 + 无边界 Cluster 横滑带 + 叙事流) ---- */
  if (section === 'overview') {
    const rawCount = nodes.filter((n) => n.kind === 'source').length;
    const objCount = nodes.length - rawCount;
    return (
      <div className={s.canvasInner} data-quemira-section="overview">
        <header className={s.pageHead}>
          <div>
            <h1 className={s.pageTitle}>概览 · 认知态势</h1>
            <p className={s.pageSub}>
              全部指标由当前本地图谱实时聚合（Local preview dataset，绝无虚构数据）。
            </p>
          </div>
        </header>

        <div className={s.kpiGrid}>
          <div className={s.kpiCard}>
            <span className={s.kpiLabel}>STRUCTURED OBJECTS</span>
            <span className={s.kpiValue}>{objCount}</span>
            <span className={s.kpiHint}>记忆 · 决策 · 概念 · 假说</span>
          </div>
          <div className={s.kpiCard}>
            <span className={s.kpiLabel}>RAW SOURCES</span>
            <span className={s.kpiValue}>{rawCount}</span>
            <span className={s.kpiHint}>可溯源一手文档与日志</span>
          </div>
          <div className={s.kpiCard}>
            <span className={s.kpiLabel}>CLUSTERS</span>
            <span className={s.kpiValue}>{clusters.length}</span>
            <span className={s.kpiHint}>近 7 日共 {total7d} 次活动</span>
          </div>
          <div className={s.kpiCard}>
            <span className={s.kpiLabel}>PENDING PROPOSALS</span>
            <span className={s.kpiValue} style={{ color: pendingProposals.length > 0 ? '#f9a8d4' : '#f5f7fd' }}>
              {pendingProposals.length}
            </span>
            <span className={s.kpiHint}>待人工裁决的语义提案</span>
          </div>
        </div>

        {/* 7-day SVG-free CSS bar chart */}
        <div className={s.chartCard}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>近 7 日归块与捕获活跃 · 7-DAY THROUGHPUT</h2>
            <span className={s.sectionCount}>{total7d} events</span>
          </div>
          <div className={s.barChart} role="img" aria-label={`7日活动总量 ${total7d}`}>
            {days7.map((val, idx) => (
              <div key={idx} className={s.barCol} title={`${DAY_LABELS[idx]}: ${val} events`}>
                <span className={s.barValue}>{val}</span>
                <span
                  className={s.barFill}
                  style={{ height: `${Math.max(8, Math.round((val / maxDay) * 76))}px` }}
                />
                <span className={s.barDay}>{DAY_LABELS[idx]}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Borderless Horizontal Cluster Strip (per OVERVIEW_REDESIGN_PLAN.md) */}
        <div className={s.hStripWrap}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>下面想整理哪个书架？ · CONTINUE WITH CLUSTERS</h2>
            <span className={s.sectionCount}>横向滚动浏览</span>
          </div>
          <div className={s.hStrip}>
            {clusters.map((cl) => (
              <button
                key={cl.id}
                type="button"
                className={s.hStripCard}
                onClick={() => onOpenCluster(cl.id)}
              >
                <span className={s.clusterMetaMono}>
                  {cl.activity7d.reduce((a, b) => a + b, 0)} events / 7d
                </span>
                <span className={s.clusterCardTitle} style={{ fontSize: 13.5 }}>
                  {cl.name}
                </span>
                <span className={s.clusterCardDesc} style={{ WebkitLineClamp: 2 }}>
                  {cl.description}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Narrative Activity Feed */}
        <section className={s.sectionBlock}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionKicker}>历史叙事流 · HISTORY FEED</h2>
            <span className={s.sectionCount}>{activity.length} 条</span>
          </div>
          <div className={s.timelineList}>
            {activity.map((entry, idx) => (
              <div
                key={entry.id}
                className={[s.timelineRow, idx === 0 ? s.timelineRowLatest : ''].join(' ').trim()}
              >
                <span className={s.actorTag} data-actor={entry.actor}>
                  {entry.actor}
                </span>
                <span>
                  <span style={{ color: 'rgba(196, 204, 230, 0.7)' }}>{entry.verb} </span>
                  <strong style={{ color: '#f3f5fc', fontWeight: 500 }}>{entry.targetTitle}</strong>
                </span>
                <span className={s.clusterMetaMono} style={{ textAlign: 'right' }}>
                  {entry.timeLabel}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* ---- 3. Automations ---- */
  if (section === 'automations') {
    const activeCount = automations.filter((a) => a.enabled).length;
    return (
      <div className={s.canvasInner} data-quemira-section="automations">
        <header className={s.pageHead}>
          <div>
            <h1 className={s.pageTitle}>自动化管线</h1>
            <p className={s.pageSub}>
              {activeCount} / {automations.length} 条规则启用中 · 所有自动变更均先产出提案等待人工确认。
            </p>
          </div>
        </header>

        <div className={s.timelineList}>
          {automations.map((auto) => (
            <div key={auto.id} className={s.autoRow}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 550, color: '#f3f5fc' }}>
                    {auto.name}
                  </span>
                  <span className={s.coreTag}>{auto.cadence}</span>
                </div>
                <p className={s.pageSub} style={{ marginTop: 4 }}>
                  {auto.description}
                </p>
                <span className={s.clusterMetaMono} style={{ display: 'inline-block', marginTop: 6 }}>
                  {auto.pipeline}
                </span>
              </div>
              <span className={s.clusterMetaMono}>{auto.lastRunLabel}</span>
              <button
                type="button"
                className={s.btnGhost}
                onClick={() => {
                  runAutomationPreview(auto.id);
                  pushToast({ message: `已试运行「${auto.name}」`, tone: 'ok' });
                }}
              >
                立即试跑
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={auto.enabled}
                aria-label={`启用 ${auto.name}`}
                className={[s.switch, auto.enabled ? s.switchOn : ''].join(' ').trim()}
                onClick={() => toggleAutomation(auto.id)}
              >
                <span className={s.knob} />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ---- 4. User Profile (Dual-Track Explicit vs Implicit Half-Life) ---- */
  if (section === 'profile') {
    const explicit = profileItems.filter((i) => i.track === 'explicit');
    const implicit = profileItems.filter((i) => i.track === 'implicit');
    return (
      <div className={s.canvasInner} data-quemira-section="profile">
        <header className={s.pageHead}>
          <div>
            <h1 className={s.pageTitle}>用户画像 · 双轨透明层</h1>
            <p className={s.pageSub}>
              独立于 GSC 知识库的透明个人偏好层。隐式洞察按 14 天半衰期自然衰减，仅在你确认后晋升为显式偏好。
            </p>
          </div>
        </header>

        <form
          className={s.captureCard}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!profileDraft.trim()) return;
            addExplicitProfileItem(profileDraft);
            setProfileDraft('');
            pushToast({ message: '已添加显式偏好', tone: 'ok' });
          }}
        >
          <input
            className={s.searchInput}
            style={{ flex: 1, width: 'auto', paddingLeft: 10 }}
            placeholder="新增一条你希望 AI 始终遵守的显式偏好…"
            value={profileDraft}
            onChange={(e) => setProfileDraft(e.target.value)}
          />
          <button type="submit" className={s.btnPrimary} disabled={!profileDraft.trim()}>
            添加偏好
          </button>
        </form>

        <div className={s.profileSplit}>
          <div className={s.profileTrackCard}>
            <div className={s.sectionHead}>
              <h2 className={s.sectionKicker}>显式偏好 · EXPLICIT ({explicit.length})</h2>
              <span className={s.clusterMetaMono}>永不自动衰减</span>
            </div>
            {explicit.map((item) => (
              <div key={item.id} className={s.profileItem}>
                <div style={{ fontSize: 13, lineHeight: 1.5, color: '#f3f5fc' }}>{item.label}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className={s.clusterMetaMono}>{item.evidence}</span>
                  <button
                    type="button"
                    className={s.starJumpBtn}
                    style={{ color: 'rgba(206, 214, 238, 0.55)' }}
                    onClick={() => dismissProfileItem(item.id)}
                  >
                    移除
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className={s.profileTrackCard}>
            <div className={s.sectionHead}>
              <h2 className={s.sectionKicker}>隐式洞察 · IMPLICIT ({implicit.length})</h2>
              <span className={s.clusterMetaMono}>14 天半衰期</span>
            </div>
            {implicit.length === 0 ? (
              <div className={s.emptyState}>当前无待复核的隐式洞察</div>
            ) : (
              implicit.map((item) => (
                <div key={item.id} className={s.profileItem}>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: '#e6e9f2' }}>{item.label}</div>
                  <span className={s.clusterMetaMono}>{item.evidence}</span>
                  <div className={s.decayTrack}>
                    <div className={s.decayFill} style={{ width: `${item.confidence}%` }} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className={s.clusterMetaMono}>
                      置信度 {item.confidence}% · 剩余 {item.decayDaysLeft ?? 0} 天
                    </span>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        type="button"
                        className={s.starJumpBtn}
                        onClick={() => {
                          promoteProfileItem(item.id);
                          pushToast({ message: '已升为显式偏好', tone: 'ok' });
                        }}
                      >
                        固定为偏好
                      </button>
                      <button
                        type="button"
                        className={s.starJumpBtn}
                        style={{ color: 'rgba(206, 214, 238, 0.55)' }}
                        onClick={() => dismissProfileItem(item.id)}
                      >
                        遗忘
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---- 5. Sync & Integrations ---- */
  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(MCP_SNIPPET);
      setMcpCopied(true);
      pushToast({ message: '已复制 MCP 配置片段', tone: 'ok' });
      window.setTimeout(() => setMcpCopied(false), 1600);
    } catch {
      pushToast({ message: '剪贴板不可用', tone: 'warn' });
    }
  };

  return (
    <div className={s.canvasInner} data-quemira-section="sync">
      <header className={s.pageHead}>
        <div>
          <h1 className={s.pageTitle}>同步与接入</h1>
          <p className={s.pageSub}>
            当前运行在本地离线预览模式（Local preview dataset），未连接外部实时 GSC 后端进程。
          </p>
        </div>
      </header>

      <div className={s.syncBay}>
        <div className={s.syncFlow}>
          <div className={s.syncNode}>
            <span className={s.kpiLabel}>Sources</span>
            <span style={{ fontSize: 13.5, fontWeight: 550, color: '#f3f5fc' }}>Notes / Files / GitHub</span>
            <span className={s.clusterMetaMono}>增量监听与外部文档</span>
          </div>
          <span className={s.syncConnector} aria-hidden />
          <div className={[s.syncNode, s.syncNodeCore].join(' ')}>
            <span className={s.kpiLabel} style={{ color: '#93c5fd' }}>Core Engine</span>
            <span style={{ fontSize: 13.5, fontWeight: 600, color: '#ffffff' }}>GSC Core (Local)</span>
            <span className={s.clusterMetaMono}>Provenance · Clusters · Decay</span>
          </div>
          <span className={s.syncConnector} aria-hidden />
          <div className={s.syncNode}>
            <span className={s.kpiLabel}>Consumers</span>
            <span style={{ fontSize: 13.5, fontWeight: 550, color: '#f3f5fc' }}>Thylas / MCP Clients</span>
            <span className={s.clusterMetaMono}>星空 · 网格 · Chat 上下文</span>
          </div>
        </div>
      </div>

      <section className={s.sectionBlock}>
        <div className={s.sectionHead}>
          <h2 className={s.sectionKicker}>MCP 接入配置示例 · ENDPOINT SNIPPET</h2>
          <button type="button" className={s.btnGhost} onClick={() => void handleCopyMcp()}>
            {mcpCopied ? '已复制' : '复制 JSON'}
          </button>
        </div>
        <pre className={s.codeBox}>{MCP_SNIPPET}</pre>
      </section>
    </div>
  );
}
