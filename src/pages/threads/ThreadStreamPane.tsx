import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  extractCodeBlocks,
  formatThreadAge,
  type ThreadRecord,
  type ThreadTabId,
} from '../../lib/threads';
import { routes } from '../../lib/routes';
import { historyFor, streamChat } from '../../services/ai/stream';
import {
  chooseAiModel,
  getAiEffort,
  refreshAiStatus,
  setAiEffort,
  togglePinModel,
  useAiProbing,
  useAiSelection,
  useAiStatus,
  usePinnedModels,
} from '../../state/ai';
import {
  addArtifact,
  addUserMessage,
  appendAssistantDelta,
  beginAssistantMessage,
  finishAssistantMessage,
  resolveThreadDecision,
} from '../../state/threads';
import { pushToast } from '../../state/toast';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { CoworkerCotTimeline } from '../../components/cot/CoworkerCotTimeline';
import type { CotItem } from '../../components/cot/types';
import { ModelPicker } from '../../components/ModelPicker';
import { IconClose } from '../../components/icons';
import { MarkdownBody } from '../chat/Markdown';
import s from './threads.module.css';

const controllers = new Map<string, AbortController>();

function buildThreadContextPrefix(thread: ThreadRecord, quotedRef?: string): string {
  const parts: string[] = [`[Thread: ${thread.title}]`];
  if (thread.contextRefs.length > 0) {
    parts.push(`Bound context: ${thread.contextRefs.map((c) => c.label).join(', ')}`);
  }
  if (thread.archNodes.length > 0) {
    parts.push(
      `Current architecture nodes: ${thread.archNodes.map((n) => `${n.name} (${n.tech})`).join(', ')}`,
    );
  }
  const decided = thread.decisions.filter((d) => d.status === 'decided');
  if (decided.length > 0) {
    parts.push(`Decisions made: ${decided.map((d) => `${d.topic}=${d.chosenLabel}`).join('; ')}`);
  }
  if (quotedRef) parts.push(`Focused reference: ${quotedRef}`);
  return parts.join('\n');
}

export type ThreadStreamPaneProps = {
  thread: ThreadRecord;
  quotedRef: string;
  onClearQuote: () => void;
  onOpenTab: (tab: ThreadTabId, artifactId?: string) => void;
  starterMode?: boolean;
  starterPrompts?: string[];
  widthPx?: number;
};

export function ThreadStreamPane({
  thread,
  quotedRef,
  onClearQuote,
  onOpenTab,
  starterMode = false,
  starterPrompts = [],
  widthPx,
}: ThreadStreamPaneProps) {
  const navigate = useNavigate();
  const status = useAiStatus();
  const selection = useAiSelection();
  const effort = getAiEffort();
  const probing = useAiProbing();
  const pinnedKeys = usePinnedModels();

  const [draft, setDraft] = useState('');
  const [openCotIds, setOpenCotIds] = useState<Set<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lastMsg = thread.messages.at(-1);
  const isStreaming = Boolean(lastMsg?.role === 'assistant' && lastMsg.streaming);

  useEffect(() => {
    if (quotedRef) textareaRef.current?.focus();
  }, [quotedRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isStreaming) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 140) {
      el.scrollTop = el.scrollHeight;
    }
  }, [thread.messages, isStreaming]);

  const toggleCot = (msgId: string) => {
    setOpenCotIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const handleStop = () => {
    controllers.get(thread.id)?.abort();
    controllers.delete(thread.id);
  };

  const handleSend = (rawText?: string) => {
    const clean = (rawText ?? draft).trim();
    if (!clean || isStreaming) return;
    const refToSend = quotedRef.trim() || undefined;
    setDraft('');
    onClearQuote();

    const priorHistory = historyFor(
      thread.messages
        .filter((m) => !m.streaming && m.text.trim() !== '')
        .map((m) => ({ role: m.role, text: m.text })),
    );

    addUserMessage(thread.id, clean, refToSend);
    const assistant = beginAssistantMessage(thread.id, 'Thylas');
    if (!assistant) return;

    const controller = new AbortController();
    controllers.set(thread.id, controller);

    const promptWithContext = `${buildThreadContextPrefix(thread, refToSend)}\n\n${clean}`;
    void streamChat(
      promptWithContext,
      priorHistory,
      controller.signal,
      (chunk) => appendAssistantDelta(thread.id, assistant.id, chunk),
      selection,
      effort,
    ).then((result) => {
      controllers.delete(thread.id);
      if (result.ok) {
        finishAssistantMessage(thread.id, assistant.id, {
          model: result.provider ? `${result.provider}/${result.model}` : result.model || undefined,
          ms: result.ms,
        });
      } else {
        finishAssistantMessage(thread.id, assistant.id, { error: result.error.message });
      }
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handlePromoteBlocks = (messageId: string, text: string) => {
    const blocks = extractCodeBlocks(text);
    if (blocks.length === 0) return;
    let firstId: string | undefined;
    for (const block of blocks) {
      const created = addArtifact(thread.id, {
        title: block.title,
        kind: block.kind,
        lang: block.lang,
        content: block.content,
        sourceMessageId: messageId,
      });
      if (created && !firstId) firstId = created.id;
    }
    pushToast({ message: `已收入 ${blocks.length} 个产物至右侧工作台`, tone: 'ok' });
    onOpenTab('artifacts', firstId);
  };

  const composerEl = (
    <div
      className={[s.composerDock, starterMode ? s.composerDockCentered : ''].join(' ').trim()}
    >
      <div className={s.composerBox}>
        {quotedRef ? (
          <div className={s.composerRefChip} data-composer-quote>
            <span className={s.composerRefText}>引用：{quotedRef}</span>
            <button
              type="button"
              className={s.composerRefClear}
              aria-label="Clear quote"
              onClick={onClearQuote}
            >
              <IconClose size={10} />
            </button>
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          rows={starterMode ? 3 : 2}
          className={s.composerTextarea}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            starterMode
              ? '描述目标、贴入约束或规模预估——架构图、SQL 和选型清单会随讨论自然长出…'
              : '继续讨论、要求修改右侧产物，或点击架构图节点引用提问…'
          }
          data-thread-composer
        />

        <div className={s.composerFoot}>
          <div className={s.composerFootLeft}>
            <ModelPicker
              status={status}
              selection={selection}
              effort={effort}
              probing={probing}
              pinnedKeys={pinnedKeys}
              size="sm"
              align="left"
              placement="up"
              onSelect={chooseAiModel}
              onChangeEffort={setAiEffort}
              onTogglePin={togglePinModel}
              onRefresh={() => void refreshAiStatus()}
              onManageModels={() => navigate(routes.settings('models'))}
            />
          </div>
          {isStreaming ? (
            <button type="button" className={s.sendBtn} onClick={handleStop}>
              ■ 停止
            </button>
          ) : (
            <button
              type="button"
              className={s.sendBtn}
              disabled={!draft.trim()}
              onClick={() => handleSend()}
              data-thread-send
            >
              ↑
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (starterMode && thread.messages.length === 0) {
    return (
      <div className={s.starterWrap}>
        <div className={s.starterInner}>
          <div className={s.starterHead}>
            <h1 className={s.starterTitle}>{thread.title}</h1>
            <p className={s.starterSub}>
              先抛问题或贴入约束。一旦产生架构图、代码/SQL 或选型决策，右侧工作台会自动展开。
            </p>
          </div>
          {composerEl}
          {starterPrompts.length > 0 ? (
            <div className={s.starterPrompts}>
              {starterPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={s.starterPromptBtn}
                  onClick={() => handleSend(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <section
      className={s.leftPane}
      style={widthPx ? { width: `${widthPx}px`, flex: '0 0 auto' } : { flex: 1 }}
      data-thread-stream
    >
      <div className={s.streamScroll} ref={scrollRef}>
        <div className={starterMode ? s.streamInnerCentered : s.streamStack}>
          {thread.messages.map((msg) => {
            const cotExpanded = openCotIds.has(msg.id);
            const decision = msg.decisionId
              ? thread.decisions.find((d) => d.id === msg.decisionId)
              : undefined;
            const codeBlocks =
              msg.role === 'assistant' && !msg.streaming ? extractCodeBlocks(msg.text) : [];
            const alreadyPromoted = Boolean(
              msg.artifactRefs?.some((r) => r.meta === '已收入工作台'),
            );

            return (
              <article key={msg.id} className={s.msg}>
                <div className={s.msgMeta}>
                  <span className={s.msgAuthor}>
                    {msg.coworkerId ? <CoworkerAvatar id={msg.coworkerId} size={18} /> : null}
                    {msg.author}
                  </span>
                  <span className={s.msgAge}>
                    {msg.ms ? `${msg.ms} ms · ` : ''}
                    {formatThreadAge(msg.at)}
                  </span>
                </div>

                {msg.quotedRef ? (
                  <span className={s.quotedTag}>引用：{msg.quotedRef}</span>
                ) : null}

                {msg.role === 'assistant' && msg.cotSummary && msg.cotSteps?.length ? (
                  <>
                    <button
                      type="button"
                      className={s.cotToggle}
                      onClick={() => toggleCot(msg.id)}
                    >
                      <span>{cotExpanded ? '▾' : '▸'}</span>
                      <span>{msg.cotSummary}</span>
                    </button>
                    {cotExpanded ? (
                      <div className={s.cotBox}>
                        <CoworkerCotTimeline
                          items={msg.cotSteps as unknown as CotItem[]}
                          density="compact"
                          locale="zh"
                        />
                      </div>
                    ) : null}
                  </>
                ) : null}

                {msg.role === 'user' ? (
                  <div className={s.userBody}>{msg.text}</div>
                ) : msg.text ? (
                  <div className={s.assistantBody}>
                    <MarkdownBody source={msg.text} caret={msg.streaming} />
                  </div>
                ) : msg.streaming ? (
                  <span className={s.streamingPulse}>正在思考…</span>
                ) : null}

                {msg.error ? <div className={s.msgError}>{msg.error}</div> : null}

                {msg.artifactRefs && msg.artifactRefs.length > 0 ? (
                  <div className={s.artifactRow}>
                    {msg.artifactRefs.map((ref, idx) => (
                      <button
                        key={`${ref.label}-${idx}`}
                        type="button"
                        className={s.artifactPill}
                        onClick={() => onOpenTab(ref.tab, ref.artifactId)}
                      >
                        <span>{ref.label}</span>
                        <span className={s.artifactPillMeta}>{ref.meta} →</span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {codeBlocks.length > 0 && !alreadyPromoted ? (
                  <div>
                    <button
                      type="button"
                      className={s.promoteBtn}
                      onClick={() => handlePromoteBlocks(msg.id, msg.text)}
                    >
                      + 收入右侧工作台 ({codeBlocks.length} 个代码块)
                    </button>
                  </div>
                ) : null}

                {decision && decision.options ? (
                  <div
                    className={[
                      s.decisionCard,
                      decision.status === 'pending' ? s.decisionCardPending : '',
                    ]
                      .join(' ')
                      .trim()}
                    data-decision-card={decision.id}
                  >
                    <span
                      className={[
                        s.decisionHead,
                        decision.status === 'decided' ? s.decisionHeadDone : '',
                      ]
                        .join(' ')
                        .trim()}
                    >
                      {decision.status === 'pending'
                        ? `需要你拍板：${decision.topic}`
                        : `✓ 已拍板：${decision.chosenLabel}（已同步至架构图与选型表）`}
                    </span>
                    {decision.question ? <p className={s.decisionQ}>{decision.question}</p> : null}
                    <div className={s.decisionOpts}>
                      {decision.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-decision-opt={opt.id}
                          className={[
                            s.decisionBtn,
                            decision.chosenOptionId === opt.id ? s.decisionBtnChosen : '',
                          ]
                            .join(' ')
                            .trim()}
                          onClick={() => {
                            resolveThreadDecision(thread.id, decision.id, opt.id);
                            pushToast({
                              message: `已选定 ${opt.label.replace('（推荐）', '')}`,
                              detail: '架构图与任务清单已同步更新',
                              tone: 'ok',
                            });
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>

      {composerEl}
    </section>
  );
}
