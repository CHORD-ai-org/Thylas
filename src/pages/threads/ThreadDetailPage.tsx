import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  availableWorkbenchTabs,
  effectiveLayoutMode,
  hasDeliverables,
  type ThreadLayoutMode,
  type ThreadTabId,
} from '../../lib/threads';
import { getWorkspace } from '../../data/selectors';
import { routes } from '../../lib/routes';
import {
  archiveThread,
  listThreadsForWorkspace,
  renameThread,
  useThreads,
} from '../../state/threads';
import { pushToast } from '../../state/toast';
import { Button, EmptyState } from '../../components/ui';
import { IconChevron } from '../../components/icons';
import { ThreadStreamPane } from './ThreadStreamPane';
import { ThreadWorkbenchPane } from './ThreadWorkbenchPane';
import s from './threads.module.css';

const STARTER_PROMPTS = [
  '帮我设计一套可演进的后端架构与核心数据库表',
  '拆解这个方案的关键技术选型与风险边界',
  '列出 5 条可立即执行的工程推进清单',
];

export function ThreadDetailPage() {
  const { wsId = '', threadId = '' } = useParams();
  const navigate = useNavigate();
  const threads = useThreads();
  const ws = getWorkspace(wsId);

  const thread = useMemo(
    () => threads.find((t) => t.id === threadId && t.wsId === wsId) ?? null,
    [threads, threadId, wsId],
  );
  const siblingThreads = useMemo(() => listThreadsForWorkspace(wsId), [threads, wsId]);

  const [layoutPref, setLayoutPref] = useState<ThreadLayoutMode>('auto');
  const [activeTab, setActiveTab] = useState<ThreadTabId>('diagram');
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [quotedRef, setQuotedRef] = useState('');
  const [canvasDraft, setCanvasDraft] = useState('');

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  /* Elastic drag divider width for left pane (default 44% of container). */
  const splitRef = useRef<HTMLDivElement>(null);
  const [leftWidthPx, setLeftWidthPx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setLayoutPref('auto');
    setQuotedRef('');
    setEditingTitle(false);
    setSwitcherOpen(false);
    setMenuOpen(false);
    setLeftWidthPx(null);
    if (thread) {
      const tabs = availableWorkbenchTabs(thread);
      const preferred =
        thread.defaultTab && tabs.some((t) => t.id === thread.defaultTab)
          ? thread.defaultTab
          : (tabs[0]?.id ?? 'artifacts');
      setActiveTab(preferred);
      setActiveArtifactId(thread.artifacts[0]?.id ?? null);
    }
  }, [threadId]);

  /* Keyboard shortcuts: ⌘\ cycles split/canvas, Esc exits canvas or popovers. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setLayoutPref((cur) => (cur === 'canvas' ? 'split' : 'canvas'));
      } else if (e.key === 'Escape') {
        setSwitcherOpen(false);
        setMenuOpen(false);
        if (editingTitle) setEditingTitle(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingTitle]);

  /* Pointer drag for the 1px splitter between left stream and right workbench. */
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const box = splitRef.current?.getBoundingClientRect();
      if (!box) return;
      const next = e.clientX - box.left;
      const minLeft = 320;
      const maxLeft = Math.max(minLeft, box.width - 360);
      setLeftWidthPx(Math.min(maxLeft, Math.max(minLeft, Math.round(next))));
    };
    const onUp = () => setDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging]);

  if (!ws || !thread) {
    return (
      <EmptyState
        title="Thread not found"
        hint="It may have been removed or belongs to another workspace."
        action={
          <Button size="sm" onClick={() => navigate(ws ? routes.workspace(ws.id) : routes.overview())}>
            Back to Workspace
          </Button>
        }
      />
    );
  }

  const mode = effectiveLayoutMode(thread, layoutPref);
  const canSplit = hasDeliverables(thread);

  const handleOpenTab = (tab: ThreadTabId, artifactId?: string) => {
    setActiveTab(tab);
    if (artifactId) setActiveArtifactId(artifactId);
    if (layoutPref === 'stream') setLayoutPref('split');
  };

  const handleQuoteRef = (label: string) => {
    setQuotedRef(label);
    if (mode === 'canvas') setLayoutPref('split');
  };

  const startEditTitle = () => {
    setTitleDraft(thread.title);
    setEditingTitle(true);
    setSwitcherOpen(false);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    if (titleDraft.trim() && titleDraft.trim() !== thread.title) {
      renameThread(thread.id, titleDraft.trim());
    }
  };

  const handleCanvasPillSubmit = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const text = canvasDraft.trim();
    if (!text) return;
    setQuotedRef(text);
    setCanvasDraft('');
    setLayoutPref('split');
  };

  const computeInitialLeftWidth = (): number | undefined => {
    if (leftWidthPx !== null) return leftWidthPx;
    const w = splitRef.current?.clientWidth ?? 0;
    return w > 760 ? Math.round(w * 0.44) : undefined;
  };

  const onDividerDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };

  return (
    <div className={s.page} data-thread-detail={thread.id} data-thread-mode={mode}>
      {/* 44px Linear Top Header */}
      <header className={s.header}>
        <div className={s.headerLeft}>
          <Link to={routes.workspace(ws.id)} className={s.backLink}>
            ← {ws.name}
          </Link>
          <span className={s.crumbSlash} aria-hidden>
            /
          </span>
          <div className={s.titleWrap}>
            {editingTitle ? (
              <input
                autoFocus
                className={s.titleInput}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
              />
            ) : (
              <button
                type="button"
                className={s.titleBtn}
                onClick={startEditTitle}
                title="点击重命名"
              >
                <span className={s.statusDot} data-status={thread.status} aria-hidden />
                <span className={s.titleText}>{thread.title}</span>
              </button>
            )}

            <button
              type="button"
              className={s.switcherBtn}
              aria-label="Switch thread"
              onClick={() => {
                setSwitcherOpen((v) => !v);
                setMenuOpen(false);
              }}
            >
              <IconChevron size={12} />
            </button>

            {switcherOpen ? (
              <div className={s.popover} role="menu">
                <span className={s.popoverLabel}>{ws.name} · Threads</span>
                {siblingThreads.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={[
                      s.popoverItem,
                      item.id === thread.id ? s.popoverItemOn : '',
                    ]
                      .join(' ')
                      .trim()}
                    onClick={() => {
                      setSwitcherOpen(false);
                      navigate(routes.thread(ws.id, item.id));
                    }}
                  >
                    <span className={s.statusDot} data-status={item.status} aria-hidden />
                    <span className={s.popoverItemText}>{item.title}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className={s.headerRight}>
          {canSplit ? (
            <>
              <button
                type="button"
                className={[s.headerBtn, mode === 'stream' ? s.headerBtnActive : '']
                  .join(' ')
                  .trim()}
                onClick={() => setLayoutPref(mode === 'stream' ? 'split' : 'stream')}
              >
                {mode === 'stream' ? '展开工作台' : '仅看对话'}
              </button>
              <button
                type="button"
                className={[s.headerBtn, mode === 'canvas' ? s.headerBtnActive : '']
                  .join(' ')
                  .trim()}
                data-thread-canvas-toggle
                onClick={() => setLayoutPref(mode === 'canvas' ? 'split' : 'canvas')}
              >
                {mode === 'canvas' ? '展开对话栏' : '全屏看产物'}
              </button>
            </>
          ) : null}

          <div className={s.titleWrap}>
            <button
              type="button"
              className={s.headerIconBtn}
              aria-label="Thread options"
              onClick={() => {
                setMenuOpen((v) => !v);
                setSwitcherOpen(false);
              }}
            >
              ···
            </button>
            {menuOpen ? (
              <div className={[s.popover, s.popoverRight].join(' ')} role="menu">
                <button
                  type="button"
                  className={s.popoverItem}
                  onClick={() => {
                    setMenuOpen(false);
                    startEditTitle();
                  }}
                >
                  重命名 Thread
                </button>
                <button
                  type="button"
                  className={s.popoverItem}
                  onClick={() => {
                    setMenuOpen(false);
                    const md = thread.messages
                      .map((m) => `### ${m.author}\n\n${m.text}`)
                      .join('\n\n---\n\n');
                    void navigator.clipboard?.writeText(`# ${thread.title}\n\n${md}`);
                    pushToast({ message: '已复制整条对话为 Markdown', tone: 'plain' });
                  }}
                >
                  复制为 Markdown
                </button>
                <div className={s.popoverSep} />
                <button
                  type="button"
                  className={[s.popoverItem, thread.status !== 'archived' ? s.popoverItemDanger : '']
                    .join(' ')
                    .trim()}
                  onClick={() => {
                    setMenuOpen(false);
                    const nextArchived = thread.status !== 'archived';
                    archiveThread(thread.id, nextArchived);
                    pushToast({
                      message: nextArchived ? '已归档 Thread' : '已恢复 Thread',
                      tone: 'plain',
                    });
                  }}
                >
                  {thread.status === 'archived' ? '恢复为活跃' : '归档 Thread'}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Elastic Stage (Strictly max 2 panes!) */}
      {mode === 'stream' ? (
        <ThreadStreamPane
          thread={thread}
          quotedRef={quotedRef}
          onClearQuote={() => setQuotedRef('')}
          onOpenTab={handleOpenTab}
          starterMode
          starterPrompts={STARTER_PROMPTS}
        />
      ) : mode === 'canvas' ? (
        <div className={s.splitBody} style={{ flexDirection: 'column' }}>
          <ThreadWorkbenchPane
            thread={thread}
            activeTab={activeTab}
            activeArtifactId={activeArtifactId}
            fullWidth
            onSelectTab={setActiveTab}
            onSelectArtifact={setActiveArtifactId}
            onQuoteRef={handleQuoteRef}
          />
          <div className={s.canvasPillDock}>
            <div className={s.canvasPill} data-canvas-pill>
              <input
                type="text"
                className={s.canvasPillInput}
                value={canvasDraft}
                onChange={(e) => setCanvasDraft(e.target.value)}
                onKeyDown={handleCanvasPillSubmit}
                placeholder="对当前产物输入修改指令，回车展开对话…"
              />
              <button
                type="button"
                className={s.headerBtn}
                onClick={() => setLayoutPref('split')}
              >
                看对话
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className={s.splitBody} ref={splitRef}>
          <ThreadStreamPane
            thread={thread}
            quotedRef={quotedRef}
            onClearQuote={() => setQuotedRef('')}
            onOpenTab={handleOpenTab}
            widthPx={computeInitialLeftWidth()}
          />
          <div
            className={[s.divider, dragging ? s.dividerDragging : ''].join(' ').trim()}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize thread panes"
            onMouseDown={onDividerDown}
          />
          <ThreadWorkbenchPane
            thread={thread}
            activeTab={activeTab}
            activeArtifactId={activeArtifactId}
            onSelectTab={setActiveTab}
            onSelectArtifact={setActiveArtifactId}
            onQuoteRef={handleQuoteRef}
          />
        </div>
      )}
    </div>
  );
}
