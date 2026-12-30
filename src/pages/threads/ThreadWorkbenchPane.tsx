import { useMemo, useState } from 'react';
import type {
  ArchLayerId,
  ThreadArtifact,
  ThreadRecord,
  ThreadTabId,
} from '../../lib/threads';
import { availableWorkbenchTabs, buildArtifactMarkdown } from '../../lib/threads';
import { filesIn } from '../../data/selectors';
import { listNotes, createNote, saveNote } from '../../state/notes';
import { coworkersView } from '../../state/coworkers';
import {
  acceptArtifactDiff,
  addArchNode,
  addContextRef,
  addThreadTask,
  removeArchNode,
  removeContextRef,
  resolveThreadDecision,
  syncContextRef,
  toggleThreadTask,
} from '../../state/threads';
import { pushToast } from '../../state/toast';
import { MarkdownBody } from '../chat/Markdown';
import { IconClose, IconPlus } from '../../components/icons';
import s from './threads.module.css';

const LAYER_META: { id: ArchLayerId; label: string; arrowAfter?: string }[] = [
  { id: 'edge', label: '01 · 接入层', arrowAfter: '↓ HTTPS / SSE Stream' },
  { id: 'service', label: '02 · 应用与异步执行层', arrowAfter: '↓ SQL / Pub-Sub / Presigned URL' },
  { id: 'data', label: '03 · 数据与存储层' },
];

export type ThreadWorkbenchPaneProps = {
  thread: ThreadRecord;
  activeTab: ThreadTabId;
  activeArtifactId: string | null;
  fullWidth?: boolean;
  onSelectTab: (tab: ThreadTabId) => void;
  onSelectArtifact: (id: string) => void;
  onQuoteRef: (label: string) => void;
};

export function ThreadWorkbenchPane({
  thread,
  activeTab,
  activeArtifactId,
  fullWidth = false,
  onSelectTab,
  onSelectArtifact,
  onQuoteRef,
}: ThreadWorkbenchPaneProps) {
  const tabs = availableWorkbenchTabs(thread);
  const currentTab: ThreadTabId = tabs.some((t) => t.id === activeTab)
    ? activeTab
    : (tabs[0]?.id ?? 'artifacts');

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    thread.archNodes.find((n) => n.highlight === 'warn')?.id ?? thread.archNodes[0]?.id ?? null,
  );
  const [addingNode, setAddingNode] = useState(false);
  const [nodeLayer, setNodeLayer] = useState<ArchLayerId>('service');
  const [nodeName, setNodeName] = useState('');
  const [nodeTech, setNodeTech] = useState('');
  const [viewMode, setViewMode] = useState<'diff' | 'source'>('diff');
  const [taskDraft, setTaskDraft] = useState('');
  const [taskOwner, setTaskOwner] = useState('未指派');
  const [addingContext, setAddingContext] = useState(false);

  const selectedNode =
    thread.archNodes.find((n) => n.id === selectedNodeId) ?? thread.archNodes[0] ?? null;

  const activeArtifact: ThreadArtifact | null =
    thread.artifacts.find((a) => a.id === activeArtifactId) ?? thread.artifacts[0] ?? null;

  const wsCoworkers = useMemo(
    () => coworkersView().filter((cw) => cw.memberships.some((m) => m.wsId === thread.wsId)),
    [thread.wsId],
  );

  const availableNotes = useMemo(
    () => listNotes().filter((n) => !n.wsId || n.wsId === thread.wsId),
    [thread.wsId],
  );

  const availableFiles = useMemo(() => filesIn(thread.wsId), [thread.wsId]);

  const handleAddNode = () => {
    const cleanName = nodeName.trim();
    if (!cleanName) return;
    const created = addArchNode(thread.id, {
      layer: nodeLayer,
      name: cleanName,
      tech: nodeTech.trim() || 'Service Module',
      note: '手动添加至当前线程架构图，可点击「针对此模块提问」让 AI 补全职责与接口边界。',
      highlight: 'none',
    });
    if (created) {
      setSelectedNodeId(created.id);
      setNodeName('');
      setNodeTech('');
      setAddingNode(false);
      pushToast({ message: `已添加模块：${cleanName}`, tone: 'ok' });
    }
  };

  const handleSaveToNote = (artifact: ThreadArtifact) => {
    const created = createNote({
      scope: 'workspace',
      wsId: thread.wsId,
      title: `${thread.title} · ${artifact.title}`,
    });
    saveNote(created.id, buildArtifactMarkdown(artifact), created.version);
    pushToast({ message: `已保存至 Workspace Notes`, detail: created.title, tone: 'ok' });
  };

  const handleCopyArtifact = (artifact: ThreadArtifact) => {
    void navigator.clipboard?.writeText(artifact.content).then(() => {
      pushToast({ message: `已复制 ${artifact.title}`, tone: 'plain' });
    });
  };

  const handleAddTask = () => {
    if (!taskDraft.trim()) return;
    addThreadTask(thread.id, taskDraft, taskOwner);
    setTaskDraft('');
    pushToast({ message: '已添加任务', tone: 'plain' });
  };

  return (
    <section className={s.rightPane} data-thread-workbench>
      <div className={s.tabBar}>
        <div className={s.tabs} role="tablist" aria-label="Thread deliverables">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={currentTab === tab.id}
              className={[s.tabBtn, currentTab === tab.id ? s.tabBtnOn : ''].join(' ').trim()}
              data-wb-tab={tab.id}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {fullWidth ? <span className={s.wbHint}>已自动保存至 Thread</span> : null}
      </div>

      <div className={s.workbenchScroll}>
        <div
          className={[s.workbenchInner, fullWidth ? s.workbenchInnerCanvas : '']
            .join(' ')
            .trim()}
        >
          {/* TAB 1: ARCHITECTURE DIAGRAM */}
          {currentTab === 'diagram' ? (
            <>
              <div className={s.wbToolbar}>
                <span className={s.wbHint}>点击服务节点查看职责，或直接带入左侧对话提问修改</span>
                <div className={s.wbActions}>
                  <button
                    type="button"
                    className={s.wbBtn}
                    onClick={() => setAddingNode((v) => !v)}
                  >
                    <IconPlus size={11} />
                    {addingNode ? '取消' : '添加模块'}
                  </button>
                </div>
              </div>

              {addingNode ? (
                <div className={s.addNodeForm}>
                  <select
                    className={s.inlineSelect}
                    value={nodeLayer}
                    onChange={(e) => setNodeLayer(e.target.value as ArchLayerId)}
                  >
                    <option value="edge">接入层</option>
                    <option value="service">应用层</option>
                    <option value="data">存储层</option>
                  </select>
                  <input
                    className={s.inlineInput}
                    placeholder="模块名称（如 Auth Service）"
                    value={nodeName}
                    onChange={(e) => setNodeName(e.target.value)}
                  />
                  <input
                    className={s.inlineInput}
                    placeholder="技术说明（如 JWT + OAuth）"
                    value={nodeTech}
                    onChange={(e) => setNodeTech(e.target.value)}
                  />
                  <button
                    type="button"
                    className={[s.wbBtn, s.wbBtnPrimary].join(' ')}
                    onClick={handleAddNode}
                  >
                    添加
                  </button>
                </div>
              ) : null}

              <div className={s.diagramCanvas} data-arch-diagram>
                {LAYER_META.map((layer) => {
                  const nodes = thread.archNodes.filter((n) => n.layer === layer.id);
                  if (nodes.length === 0) return null;
                  return (
                    <div key={layer.id} className={s.layerBlock}>
                      <span className={s.layerLabel}>{layer.label}</span>
                      <div className={s.layerGrid}>
                        {nodes.map((node) => {
                          const isSel = selectedNode?.id === node.id;
                          return (
                            <button
                              key={node.id}
                              type="button"
                              data-arch-node={node.id}
                              className={[
                                s.archNode,
                                isSel ? s.archNodeSelected : '',
                                node.highlight === 'warn' ? s.archNodeWarn : '',
                                node.highlight === 'ok' ? s.archNodeOk : '',
                              ]
                                .join(' ')
                                .trim()}
                              onClick={() => setSelectedNodeId(node.id)}
                            >
                              <div className={s.archNodeHead}>
                                <span className={s.archNodeTitle}>{node.name}</span>
                                {node.highlight === 'warn' ? (
                                  <span
                                    className={s.statusDot}
                                    data-status="needs_input"
                                    aria-label="Needs decision"
                                  />
                                ) : null}
                              </div>
                              <span className={s.archNodeTech}>{node.tech}</span>
                            </button>
                          );
                        })}
                      </div>
                      {layer.arrowAfter ? (
                        <span className={s.layerArrow}>{layer.arrowAfter}</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {selectedNode ? (
                <div className={s.nodeInspector} data-node-inspector={selectedNode.id}>
                  <div className={s.nodeInspectorText}>
                    <div className={s.nodeInspectorTitleRow}>
                      <span className={s.nodeInspectorName}>{selectedNode.name}</span>
                      <span className={s.artifactPillMeta}>{selectedNode.tech}</span>
                    </div>
                    <p className={s.nodeInspectorNote}>{selectedNode.note}</p>
                  </div>
                  <div className={s.wbActions}>
                    <button
                      type="button"
                      className={[s.wbBtn, s.wbBtnPrimary].join(' ')}
                      data-quote-node-btn
                      onClick={() => onQuoteRef(`架构图 · ${selectedNode.name}`)}
                    >
                      针对此模块提问 →
                    </button>
                    {thread.archNodes.length > 1 ? (
                      <button
                        type="button"
                        className={s.wbBtn}
                        aria-label={`Remove ${selectedNode.name}`}
                        onClick={() => {
                          removeArchNode(thread.id, selectedNode.id);
                          setSelectedNodeId(null);
                        }}
                      >
                        删除
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {/* TAB 2: ARTIFACTS (SQL / CODE / MARKDOWN + DIFF) */}
          {currentTab === 'artifacts' ? (
            activeArtifact ? (
              <>
                <div className={s.wbToolbar}>
                  <div className={s.artifactSwitcher}>
                    {thread.artifacts.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        className={[
                          s.wbBtn,
                          activeArtifact.id === art.id ? s.headerBtnActive : '',
                        ]
                          .join(' ')
                          .trim()}
                        onClick={() => onSelectArtifact(art.id)}
                      >
                        {art.title} · v{art.version}
                      </button>
                    ))}
                  </div>
                  <div className={s.wbActions}>
                    {activeArtifact.diff && activeArtifact.diff.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className={[s.wbBtn, viewMode === 'diff' ? s.headerBtnActive : '']
                            .join(' ')
                            .trim()}
                          onClick={() => setViewMode(viewMode === 'diff' ? 'source' : 'diff')}
                        >
                          {viewMode === 'diff' ? '查看全文' : '查看 Diff'}
                        </button>
                        <button
                          type="button"
                          data-accept-diff-btn
                          disabled={activeArtifact.diffAccepted}
                          className={[
                            s.wbBtn,
                            activeArtifact.diffAccepted ? s.wbBtnOk : s.wbBtnPrimary,
                          ].join(' ')}
                          onClick={() => {
                            acceptArtifactDiff(thread.id, activeArtifact.id);
                            pushToast({
                              message: `已接受 ${activeArtifact.title} 改动`,
                              tone: 'ok',
                            });
                          }}
                        >
                          {activeArtifact.diffAccepted ? '✓ 已接受改动' : '接受本次改动'}
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      className={s.wbBtn}
                      onClick={() => onQuoteRef(`产物 · ${activeArtifact.title}`)}
                    >
                      引用至对话
                    </button>
                    <button
                      type="button"
                      className={s.wbBtn}
                      onClick={() => handleCopyArtifact(activeArtifact)}
                    >
                      复制
                    </button>
                    <button
                      type="button"
                      className={s.wbBtn}
                      onClick={() => handleSaveToNote(activeArtifact)}
                    >
                      存至 Notes
                    </button>
                  </div>
                </div>

                {activeArtifact.kind === 'markdown' ? (
                  <div className={s.mdFrame}>
                    <MarkdownBody source={activeArtifact.content} />
                  </div>
                ) : activeArtifact.diff && activeArtifact.diff.length > 0 && viewMode === 'diff' ? (
                  <div className={s.codeFrame} data-artifact-diff={activeArtifact.id}>
                    {activeArtifact.diff.map((line, i) => (
                      <div
                        key={`${i}-${line.kind}`}
                        className={[
                          s.codeLine,
                          line.kind === 'add' ? s.codeLineAdd : '',
                          line.kind === 'del' ? s.codeLineDel : '',
                        ]
                          .join(' ')
                          .trim()}
                      >
                        <span className={s.codeLineNum}>{i + 1}</span>
                        <span className={s.codeLineMarker}>
                          {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                        </span>
                        <span>{line.text}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={s.codeFrame} data-artifact-source={activeArtifact.id}>
                    {activeArtifact.content.split('\n').map((line, i) => (
                      <div key={i} className={s.codeLine}>
                        <span className={s.codeLineNum}>{i + 1}</span>
                        <span className={s.codeLineMarker} />
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className={s.wbHint}>暂无产出物。在左侧对话生成 SQL、代码或文档后，可一键收入此处。</p>
            )
          ) : null}

          {/* TAB 3: DECISIONS & TASKS */}
          {currentTab === 'decisions' ? (
            <>
              {thread.decisions.length > 0 ? (
                <div className={s.ledgerSection}>
                  <span className={s.ledgerTitle}>已沉淀的技术选型</span>
                  <div className={s.ledgerList} data-decisions-list>
                    {thread.decisions.map((dec) => (
                      <div key={dec.id} className={s.ledgerRow}>
                        <div>
                          <span className={s.ledgerTopic}>{dec.topic}</span>
                          <span className={s.ledgerChoice}>{dec.chosenLabel}</span>
                        </div>
                        {dec.status === 'pending' && dec.options ? (
                          <div className={s.wbActions}>
                            {dec.options.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                className={s.wbBtn}
                                onClick={() => {
                                  resolveThreadDecision(thread.id, dec.id, opt.id);
                                  pushToast({
                                    message: `已拍板：${opt.label}`,
                                    tone: 'ok',
                                  });
                                }}
                              >
                                {opt.label.replace('（推荐）', '')}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className={dec.status === 'decided' ? s.toneOk : s.toneWarn}>
                            {dec.status === 'decided' ? '已定' : '待拍板'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className={s.ledgerSection}>
                <div className={s.wbToolbar}>
                  <span className={s.ledgerTitle}>
                    推进清单 ({thread.tasks.filter((t) => t.done).length}/{thread.tasks.length})
                  </span>
                </div>
                {thread.tasks.length > 0 ? (
                  <div className={s.ledgerList} data-tasks-list>
                    {thread.tasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        className={s.taskRow}
                        onClick={() => toggleThreadTask(thread.id, task.id)}
                      >
                        <span className={s.taskLeft}>
                          <span
                            className={[
                              s.taskCheck,
                              task.done ? s.taskCheckDone : task.isGate ? s.taskCheckGate : '',
                            ]
                              .join(' ')
                              .trim()}
                          >
                            {task.done ? '✓' : '○'}
                          </span>
                          <span
                            className={[s.taskText, task.done ? s.taskTextDone : '']
                              .join(' ')
                              .trim()}
                          >
                            {task.text}
                          </span>
                        </span>
                        <span
                          className={[
                            s.taskOwner,
                            task.isGate && !task.done ? s.taskOwnerGate : '',
                          ]
                            .join(' ')
                            .trim()}
                        >
                          {task.owner}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className={s.wbHint}>暂无待办任务，可以在下方直接新增。</p>
                )}

                <div className={s.addTaskRow}>
                  <input
                    className={s.inlineInput}
                    style={{ flex: 1 }}
                    placeholder="添加推进任务…"
                    value={taskDraft}
                    onChange={(e) => setTaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddTask();
                    }}
                  />
                  <select
                    className={s.inlineSelect}
                    value={taskOwner}
                    onChange={(e) => setTaskOwner(e.target.value)}
                  >
                    <option value="未指派">未指派</option>
                    <option value="Ceaser">Ceaser</option>
                    {wsCoworkers.map((cw) => (
                      <option key={cw.id} value={cw.name}>
                        {cw.name}
                      </option>
                    ))}
                  </select>
                  <button type="button" className={s.wbBtn} onClick={handleAddTask}>
                    添加
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {/* TAB 4: CONTEXT REFS */}
          {currentTab === 'context' ? (
            <>
              <div className={s.wbToolbar}>
                <span className={s.wbHint}>本 Thread 引用的资料（回复时会作为上下文参考）</span>
                <button
                  type="button"
                  className={s.wbBtn}
                  onClick={() => setAddingContext((v) => !v)}
                >
                  <IconPlus size={11} />
                  {addingContext ? '收起' : '添加资料'}
                </button>
              </div>

              {addingContext ? (
                <div className={s.ledgerList}>
                  {availableNotes.slice(0, 4).map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      className={s.taskRow}
                      onClick={() => {
                        addContextRef(thread.id, {
                          kind: 'note',
                          label: note.title,
                          detail: 'Workspace Note',
                          targetId: note.id,
                        });
                        setAddingContext(false);
                        pushToast({ message: `已挂载：${note.title}`, tone: 'ok' });
                      }}
                    >
                      <span className={s.taskText}>Note · {note.title}</span>
                      <span className={s.taskOwner}>挂载 +</span>
                    </button>
                  ))}
                  {availableFiles.slice(0, 4).map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      className={s.taskRow}
                      onClick={() => {
                        addContextRef(thread.id, {
                          kind: 'file',
                          label: file.name,
                          detail: `${file.size} · ${file.updated}`,
                          targetId: file.id,
                        });
                        setAddingContext(false);
                        pushToast({ message: `已挂载：${file.name}`, tone: 'ok' });
                      }}
                    >
                      <span className={s.taskText}>File · {file.name}</span>
                      <span className={s.taskOwner}>挂载 +</span>
                    </button>
                  ))}
                </div>
              ) : null}

              <div className={s.ledgerList}>
                {thread.contextRefs.length === 0 ? (
                  <div className={s.ledgerRow}>
                    <span className={s.wbHint}>尚未挂载资料，点击右上角「添加资料」挂载 Note 或 File。</span>
                  </div>
                ) : (
                  thread.contextRefs.map((ref) => (
                    <div key={ref.id} className={s.ledgerRow}>
                      <div style={{ minWidth: 0 }}>
                        <div className={s.ledgerTopic}>{ref.label}</div>
                        <div className={s.wbHint}>{ref.detail}</div>
                      </div>
                      <div className={s.wbActions}>
                        {ref.drifted ? (
                          <button
                            type="button"
                            className={[s.wbBtn, s.wbBtnPrimary].join(' ')}
                            onClick={() => {
                              syncContextRef(thread.id, ref.id);
                              pushToast({ message: `已同步新版：${ref.label}`, tone: 'ok' });
                            }}
                          >
                            同步新版
                          </button>
                        ) : (
                          <span className={s.toneOk}>已同步</span>
                        )}
                        <button
                          type="button"
                          className={s.composerRefClear}
                          aria-label={`Remove ${ref.label}`}
                          onClick={() => removeContextRef(thread.id, ref.id)}
                        >
                          <IconClose size={11} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
