import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NODE_KIND_LABEL,
  type QuemiraGridSection,
  type QuemiraNode,
} from '../../lib/quemira';
import { QUEMIRA_CONVERSATIONS } from '../../data/quemiraSeeds';
import {
  getQuemiraActivity,
  getQuemiraAutomations,
  getQuemiraClusters,
  getQuemiraEdges,
  getQuemiraNodes,
  getQuemiraProfileItems,
  getQuemiraProposals,
  setQuemiraPrefs,
  useQuemira,
} from '../../state/quemira';
import { addContextSource, newConversation, openConversation, setDock } from '../../state/chat';
import { pushToast } from '../../state/toast';
import { IconPlus, IconSearch } from '../../components/icons';
import { GridClusterViews } from './GridClusterViews';
import { GridLibraryViews } from './GridLibraryViews';
import { GridWorkspaceViews } from './GridWorkspaceViews';
import { GridInspector } from './GridInspector';
import s from './quemiraGrid.module.css';

/* ---- Minimal geometric icons for the Chinese prototype sidebar ---- */

function SideGlyph({ id }: { id: QuemiraGridSection | 'chat' | 'menu' }) {
  const p = {
    width: 14,
    height: 14,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (id === 'start') return <svg {...p}><circle cx="8" cy="8" r="5.5" /><path d="M6.8 5.6 10.6 8l-3.8 2.4z" /></svg>;
  if (id === 'overview') return <svg {...p}><path d="M2.5 5.5 8 2.5l5.5 3L8 8.5z" /><path d="M2.5 8.5 8 11.5l5.5-3" /><path d="M2.5 11.5 8 14.5l5.5-3" /></svg>;
  if (id === 'automations') return <svg {...p}><path d="M9 1.8 3.6 9H8l-1 5.2L12.4 7H8z" /></svg>;
  if (id === 'clusters') return <svg {...p}><path d="M2.2 4.2h4l1.3 1.6h6.3v6.8a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1z" /></svg>;
  if (id === 'raw') return <svg {...p}><path d="M3.8 2.4h5.4l3 3v8.2H3.8z" /><path d="M9 2.4v3h3" /></svg>;
  if (id === 'objects') return <svg {...p}><path d="M8 1.8 9.6 6.4 14.2 8 9.6 9.6 8 14.2 6.4 9.6 1.8 8 6.4 6.4z" /></svg>;
  if (id === 'profile') return <svg {...p}><circle cx="8" cy="5.8" r="2.3" /><path d="M3.2 13.4c.7-2.4 2.5-3.6 4.8-3.6s4.1 1.2 4.8 3.6" /></svg>;
  if (id === 'sync') return <svg {...p}><path d="M13 6.2A5.2 5.2 0 0 0 3.7 4.4L2.4 5.8" /><path d="M3 9.8a5.2 5.2 0 0 0 9.3 1.8l1.3-1.4" /></svg>;
  if (id === 'menu') return <svg {...p}><path d="M2.5 4h11M2.5 8h11M2.5 12h11" /></svg>;
  return <svg {...p}><path d="M2.5 3.6h11v7.4H6.6L3.8 13.4V11H2.5z" /></svg>;
}

export type GridViewProps = {
  section: QuemiraGridSection;
  selectedClusterId?: string;
  selectedNodeId?: string;
  onChangeSection: (section: QuemiraGridSection) => void;
  onOpenCluster: (clusterId: string | undefined) => void;
  onSelectNode: (nodeId: string | undefined) => void;
  onSwitchToStarfield: (nodeId?: string) => void;
};

/**
 * Full 100× Quemira Grid View (`Cognitive Vault Observatory`).
 * Seamless matte obsidian shell with complete 4-group Chinese sidebar
 * (工作台 / 对话 / 信息库 / 系统), real-time aggregated counts, keyboard
 * shortcuts (`G`, `/`, `Esc`), and slide-over provenance inspector.
 */
export function GridView({
  section,
  selectedClusterId,
  selectedNodeId,
  onChangeSection,
  onOpenCluster,
  onSelectNode,
  onSwitchToStarfield,
}: GridViewProps) {
  const store = useQuemira();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  const clusters = useMemo(() => getQuemiraClusters(store), [store]);
  const nodes = useMemo(() => getQuemiraNodes(store), [store]);
  const edges = useMemo(() => getQuemiraEdges(), []);
  const proposals = useMemo(() => getQuemiraProposals(store), [store]);
  const automations = useMemo(() => getQuemiraAutomations(store), [store]);
  const profileItems = useMemo(() => getQuemiraProfileItems(store), [store]);
  const activity = useMemo(() => getQuemiraActivity(store), [store]);

  const pendingCount = proposals.filter((p) => p.state === 'pending').length;
  const activeAutoCount = automations.filter((a) => a.enabled).length;
  const rawCount = nodes.filter((n) => n.kind === 'source').length;
  const objCount = nodes.length - rawCount;

  const selectedNode = selectedNodeId
    ? nodes.find((n) => n.id === selectedNodeId)
    : undefined;

  /* Global shortcuts: / -> focus search, G -> switch to Starfield, Esc -> close inspector */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = Boolean(target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (e.key === 'Escape') {
        if (selectedNodeId) onSelectNode(undefined);
        else if (query) setQuery('');
        return;
      }
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'g' || e.key === 'G') {
        onSwitchToStarfield(selectedNodeId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNodeId, query, onSelectNode, onSwitchToStarfield]);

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

  const startConversationWithCluster = (title: string, clusterId?: string) => {
    const conv = newConversation();
    const cl = clusterId ? clusters.find((c) => c.id === clusterId) : undefined;
    if (cl) {
      addContextSource(conv.id, {
        kind: 'note',
        name: cl.name,
        detail: `Quemira Cluster · ${cl.activity7d.reduce((a, b) => a + b, 0)} events/7d`,
      });
    }
    openConversation(conv.id);
    setDock(true);
    pushToast({ message: `已在 Chat 打开：${title.slice(0, 18)}`, tone: 'ok' });
  };

  const NavItem = ({
    id,
    label,
    badge,
    pink,
  }: {
    id: QuemiraGridSection;
    label: string;
    badge?: number;
    pink?: boolean;
  }) => (
    <button
      type="button"
      className={[s.sideItem, section === id ? s.sideItemOn : ''].join(' ').trim()}
      onClick={() => {
        onOpenCluster(undefined);
        onChangeSection(id);
      }}
      data-quemira-nav={id}
    >
      <span className={s.sideIcon}>
        <SideGlyph id={id} />
      </span>
      <span className={s.sideLabel}>{label}</span>
      {badge !== undefined && badge > 0 ? (
        <span className={[s.sideBadge, pink ? s.sideBadgePink : ''].join(' ').trim()}>
          {badge}
        </span>
      ) : null}
    </button>
  );

  return (
    <div className={s.root} data-quemira-grid>
      {/* Unified Top Bar */}
      <header className={s.topBar}>
        <div className={s.topLeft}>
          <button
            type="button"
            className={s.iconBtn}
            aria-label="切换侧边栏"
            onClick={() => setQuemiraPrefs({ sideCollapsed: !store.prefs.sideCollapsed })}
          >
            <SideGlyph id="menu" />
          </button>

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
              onClick={() => onSwitchToStarfield(selectedNodeId)}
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

        <div className={s.topRight}>
          <div className={s.searchWrap}>
            <span className={s.searchIcon} aria-hidden>
              <IconSearch size={13} />
            </span>
            <input
              ref={searchRef}
              type="text"
              className={s.searchInput}
              placeholder="搜索记忆、文件或 Cluster…"
              aria-label="搜索 Quemira"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-quemira-grid-search
            />
            {!query ? <span className={s.kbdHint}>/</span> : null}
          </div>

          <span className={s.datasetBadge} title="当前使用本地预览数据集">
            <span className={s.datasetDot} aria-hidden />
            <span>Local preview</span>
          </span>
        </div>
      </header>

      {/* 3-Pane Workspace Body */}
      <div className={s.body}>
        {!store.prefs.sideCollapsed ? (
          <aside className={s.side} aria-label="Quemira 导航">
            <div className={s.sideGroup}>
              <div className={s.sideGroupHead}>工作台</div>
              <NavItem id="start" label="开始" />
              <NavItem id="overview" label="概览" badge={pendingCount} pink />
              <NavItem id="automations" label="自动化" badge={activeAutoCount} />
            </div>

            <div className={s.sideGroup}>
              <div className={s.sideGroupHead}>
                <span>对话</span>
                <button
                  type="button"
                  className={s.sideGroupLink}
                  onClick={() => setDock(true)}
                >
                  全部 →
                </button>
              </div>
              <button
                type="button"
                className={s.newChatBtn}
                onClick={() => {
                  const conv = newConversation();
                  openConversation(conv.id);
                  setDock(true);
                }}
              >
                <IconPlus size={12} />
                <span>新对话</span>
              </button>
              {QUEMIRA_CONVERSATIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={s.sideItem}
                  onClick={() => startConversationWithCluster(c.title, c.clusterId)}
                >
                  <span className={s.sideIcon}>
                    <SideGlyph id="chat" />
                  </span>
                  <span className={s.sideLabel}>{c.title}</span>
                  {c.awaitingUser ? <span className={s.pinkDot} title="待你确认" /> : null}
                </button>
              ))}
            </div>

            <div className={s.sideGroup}>
              <div className={s.sideGroupHead}>信息库</div>
              <NavItem id="clusters" label="Cluster" badge={clusters.length} />
              <NavItem id="raw" label="原始材料" badge={rawCount} />
              <NavItem id="objects" label="知识台" badge={objCount} />
            </div>

            <div className={s.sideGroup}>
              <div className={s.sideGroupHead}>系统</div>
              <NavItem id="profile" label="用户画像" />
              <NavItem id="sync" label="同步与接入" />
            </div>
          </aside>
        ) : null}

        <main className={s.main}>
          {section === 'clusters' ? (
            <GridClusterViews
              clusters={clusters}
              nodes={nodes}
              proposals={proposals}
              activity={activity}
              query={query}
              selectedClusterId={selectedClusterId}
              selectedNodeId={selectedNodeId}
              clusterView={store.prefs.clusterView}
              onChangeClusterView={(clusterView) => setQuemiraPrefs({ clusterView })}
              onOpenCluster={onOpenCluster}
              onSelectNode={(id) => onSelectNode(id)}
              onFocusInStarfield={onSwitchToStarfield}
            />
          ) : section === 'raw' || section === 'objects' ? (
            <GridLibraryViews
              mode={section}
              nodes={nodes}
              edges={edges}
              query={query}
              selectedNodeId={selectedNodeId}
              layout={store.prefs.libraryLayout}
              density={store.prefs.density}
              onChangeLayout={(libraryLayout) => setQuemiraPrefs({ libraryLayout })}
              onChangeDensity={(density) => setQuemiraPrefs({ density })}
              onSelectNode={(id) => onSelectNode(id)}
              onFocusInStarfield={(id) => onSwitchToStarfield(id)}
            />
          ) : (
            <GridWorkspaceViews
              section={section}
              clusters={clusters}
              nodes={nodes}
              proposals={proposals}
              automations={automations}
              profileItems={profileItems}
              activity={activity}
              onOpenCluster={(clId) => {
                onChangeSection('clusters');
                onOpenCluster(clId);
              }}
              onSelectNode={(id) => onSelectNode(id)}
              onFocusInStarfield={onSwitchToStarfield}
            />
          )}
        </main>

        {selectedNode ? (
          <GridInspector
            node={selectedNode}
            nodes={nodes}
            edges={edges}
            clusters={clusters}
            onClose={() => onSelectNode(undefined)}
            onSelectNode={(id) => onSelectNode(id)}
            onOpenCluster={(clId) => {
              onChangeSection('clusters');
              onOpenCluster(clId);
              onSelectNode(undefined);
            }}
            onFocusInStarfield={(id) => onSwitchToStarfield(id)}
            onSendToChat={sendToChat}
          />
        ) : null}
      </div>
    </div>
  );
}
