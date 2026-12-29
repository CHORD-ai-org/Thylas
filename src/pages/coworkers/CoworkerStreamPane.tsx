import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { boardsIn, filesIn, getWorkspace } from '../../data/selectors';
import { AI_MAX_PROMPT, selectionLabel, type AiErr } from '../../lib/ai';
import type { Block, ContextSource, Conversation, Message } from '../../lib/chat';
import {
  CONTEXT_MAX_CHARS,
  estimateCharsFromSizeLabel,
  evaluateBudget,
  fitRangesToLimit,
  formatChars,
  type BudgetRange,
  type BudgetSourceInput,
} from '../../lib/context-budget';
import { parseInvokeToken, toContextSource, type InvokeItem, type InvokeToken } from '../../lib/invoke';
import { routes } from '../../lib/routes';
import { historyFor, streamChat } from '../../services/ai/stream';
import { captureSnapshot, detectSnapshotDrift, formatLatency } from '../../services/chat/snapshot';
import { chooseAiModel, useAiSelection, useAiStatus } from '../../state/ai';
import { artifactById } from '../../state/artifacts';
import {
  addContextSource,
  addUserMessage,
  appendDelta,
  beginAssistantMessage,
  conversationNow,
  decideConversationBlock,
  dropLastAssistant,
  finishAssistantMessage,
  newConversation,
  removeContextSource,
  updateContextSource,
} from '../../state/chat';
import { integrationsView, useConnect } from '../../state/connect';
import { listNotes, useNotes } from '../../state/notes';
import { useAppSettings } from '../../state/settings';
import { useSpaceOverview } from '../../state/spaceOverview';
import { pushToast } from '../../state/toast';
import { useWorkspaces } from '../../state/workspaces';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { IconCheck, IconClose, IconCopy, IconPlus, IconUndo } from '../../components/icons';
import { Button, IconButton } from '../../components/ui';
import { BudgetGate } from '../chat/BudgetGate';
import { InvokePalette, invokeItems, useInvokeItems } from '../chat/InvokePalette';
import { MarkdownBody } from '../chat/Markdown';
import { SnapshotView } from '../chat/SnapshotView';
import { WriteBackMenu } from '../chat/WriteBackMenu';
import chatCss from '../chat/chat.module.css';
import s from './coworkerList.module.css';

const controllers = new Map<string, AbortController>();

const NEXT_STEP: Record<AiErr['kind'], string> = {
  not_configured: 'Set an AI provider key in Settings or .env.local, then ask again.',
  unauthorized: 'Check the configured API key before retrying.',
  rate_limited: 'Wait for the rate-limit window, then ask again.',
  timeout: 'The model timed out. Asking again is reasonable.',
  network: 'Check that the local API server and network are reachable.',
  upstream: 'The model returned an upstream error. Retrying is reasonable.',
  contract: 'The reply did not match the agreed wire contract.',
};

type DraftBinding = Omit<ContextSource, 'id'> & { tempId: string };

function plainTextOf(message: Message): string {
  return message.blocks
    .filter((b): b is Extract<Block, { kind: 'text' }> => b.kind === 'text')
    .map((b) => b.text)
    .join('\n\n');
}

function formatTimeSeparator(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today ${time}`;
  const weekday = d.toLocaleDateString([], { weekday: 'long' });
  return `${weekday} ${time}`;
}

function estimateInvokeChars(item: InvokeItem): number {
  if (item.group === 'resource' && item.kind === 'note') {
    const note = listNotes().find((n) => n.id === item.id);
    return note ? note.title.length + note.body.length : 0;
  }
  if (item.group === 'resource' && item.kind === 'file') {
    const file = filesIn(item.scope).find((f) => f.id === item.id);
    if (file) return estimateCharsFromSizeLabel(file.size);
  }
  if (item.group === 'resource' && item.kind === 'board') {
    const board = boardsIn(item.scope).find((b) => b.id === item.id);
    return board ? Math.max(120, board.name.length + board.cards * 80) : 0;
  }
  return 0;
}

function toBudgetInputs(
  sources: readonly {
    id: string;
    name: string;
    kind: ContextSource['kind'];
    sizeChars?: number;
    range?: BudgetRange;
  }[],
): BudgetSourceInput[] {
  return sources.map((src) => ({
    id: src.id,
    name: src.name,
    kind: src.kind,
    totalChars: src.sizeChars ?? 0,
    ...(src.range ? { range: src.range } : {}),
    unread: src.kind === 'integration' || src.kind === 'gsc',
  }));
}

export function CoworkerStreamPane({
  coworker,
  conversation,
  workspaceId,
  onConversationCreated,
  onResumeCoworker,
}: {
  coworker: Coworker;
  conversation: Conversation | null;
  workspaceId: string;
  onConversationCreated: (id: string) => void;
  onResumeCoworker: () => void;
}) {
  useConnect();
  const workspaces = useWorkspaces();
  const selection = useAiSelection();
  const status = useAiStatus();
  const { sendKey } = useAppSettings();
  const invokeCatalog = useInvokeItems();

  const streamRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const composingRef = useRef(false);

  const [text, setText] = useState('');
  const [pending, setPending] = useState<DraftBinding[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [invoke, setInvoke] = useState<{ token: InvokeToken; caret: number } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [usage, setUsage] = useState<string[]>([]);

  const isDraft = conversation === null;
  const lastMessage = conversation?.messages.at(-1) ?? null;
  const streaming =
    lastMessage?.role === 'assistant' &&
    lastMessage.blocks.some((b) => b.kind === 'text' && b.streaming);

  /* Reset draft-only popovers when switching colleague or thread. */
  useEffect(() => {
    setPickerOpen(false);
    setModelOpen(false);
    setInvoke(null);
  }, [coworker.id, conversation?.id]);

  /* Auto-scroll while streaming when user is near the bottom. */
  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    if (streaming) {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
      if (nearBottom) el.scrollTop = el.scrollHeight;
    }
  }, [conversation?.messages, streaming]);

  /* Auto-grow pill textarea. */
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(168, Math.max(24, el.scrollHeight))}px`;
  }, [text, coworker.id, conversation?.id]);

  /* Outside click / Escape closes popovers. */
  useEffect(() => {
    if (!pickerOpen && !modelOpen) return;
    const onDown = (e: MouseEvent) => {
      if (composerRef.current?.contains(e.target as Node)) return;
      setPickerOpen(false);
      setModelOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
        setModelOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen, modelOpen]);

  /* Visible attached context sources (exclude the Coworker's implicit self-marker). */
  const activeSources = useMemo(() => {
    const raw = isDraft
      ? pending.map((p) => ({
          id: p.tempId,
          kind: p.kind,
          name: p.name,
          sourceId: p.sourceId,
          detail: p.detail,
          sizeChars: p.sizeChars,
          range: p.range,
        }))
      : conversation.context;
    const selfLower = coworker.name.toLowerCase();
    return raw.filter(
      (src) => !(src.kind === 'note' && src.name.toLowerCase() === selfLower && src.detail?.startsWith('coworker —')),
    );
  }, [isDraft, pending, conversation, coworker.name]);

  const budgetInputs = useMemo(() => toBudgetInputs(activeSources), [activeSources]);
  const budget = useMemo(() => evaluateBudget(budgetInputs, CONTEXT_MAX_CHARS), [budgetInputs]);

  const matches = useMemo(
    () =>
      invoke
        ? invokeItems(
            {
              token: invoke.token.query,
              group: invoke.token.trigger === '/' ? 'action' : 'all',
              scope: workspaceId,
            },
            invokeCatalog,
            usage,
          )
        : [],
    [invoke, invokeCatalog, usage, workspaceId],
  );

  const sendToConversation = useCallback(
    (prompt: string, conversationId: string) => {
      addUserMessage(conversationId, prompt);
      const current = conversationNow(conversationId);
      const frozenSnapshot = current ? captureSnapshot(current.context) : undefined;
      const assistant = beginAssistantMessage(conversationId);
      const controller = new AbortController();
      controllers.set(conversationId, controller);

      const history = current
        ? historyFor(
            current.messages
              .filter((m) => m.id !== assistant.id)
              .map((m) => ({ role: m.role, text: plainTextOf(m) })),
          )
        : [];

      void streamChat(
        prompt,
        history,
        controller.signal,
        (chunk) => appendDelta(conversationId, assistant.id, chunk),
        selection,
      ).then((result) => {
        controllers.delete(conversationId);
        if (result.ok) {
          finishAssistantMessage(
            conversationId,
            assistant.id,
            result.stopped
              ? { stopped: true }
              : {
                  model: result.provider
                    ? `${result.provider}/${result.model}`
                    : result.model || 'model unknown',
                  ms: result.ms,
                  ...(frozenSnapshot ? { contextSnapshot: frozenSnapshot } : {}),
                },
          );
        } else {
          finishAssistantMessage(conversationId, assistant.id, { error: result.error });
        }
      });
    },
    [selection],
  );

  const stop = useCallback(() => {
    if (!conversation) return;
    controllers.get(conversation.id)?.abort();
  }, [conversation]);

  const regenerate = useCallback(() => {
    if (!conversation) return;
    const lastUser = [...conversation.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const prompt = plainTextOf(lastUser);
    if (!prompt.trim()) return;
    controllers.get(conversation.id)?.abort();
    dropLastAssistant(conversation.id);
    sendToConversation(prompt, conversation.id);
  }, [conversation, sendToConversation]);

  const addBinding = (source: Omit<ContextSource, 'id'>) => {
    if (isDraft) {
      setPending((prev) =>
        prev.some((p) =>
          source.sourceId
            ? p.kind === source.kind && p.sourceId === source.sourceId
            : p.kind === source.kind && p.name === source.name,
        )
          ? prev
          : [
              ...prev,
              {
                ...source,
                tempId: `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              },
            ],
      );
      return;
    }
    addContextSource(conversation.id, source);
  };

  const removeBinding = (id: string) => {
    if (isDraft) {
      setPending((prev) => prev.filter((p) => p.tempId !== id));
      return;
    }
    removeContextSource(conversation.id, id);
  };

  const setBindingRange = (id: string, range: BudgetRange) => {
    if (isDraft) {
      setPending((prev) => prev.map((p) => (p.tempId === id ? { ...p, range } : p)));
      return;
    }
    updateContextSource(conversation.id, id, { range });
  };

  const truncateAllToFit = () => {
    const fitted = fitRangesToLimit(budgetInputs, CONTEXT_MAX_CHARS);
    for (const [id, range] of fitted.entries()) {
      setBindingRange(id, range);
    }
  };

  const syncInvoke = (el: HTMLTextAreaElement) => {
    const token = parseInvokeToken(el.value, el.selectionStart ?? el.value.length);
    setInvoke(token ? { token, caret: el.selectionStart ?? el.value.length } : null);
    setCursor(0);
  };

  const focusAt = (pos: number) => {
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const pickInvoke = (item: InvokeItem) => {
    if (!invoke) return;
    const { start } = invoke.token;
    const after = text.slice(invoke.caret);
    const src = toContextSource(item);
    setUsage((prev) => [item.id, ...prev.filter((u) => u !== item.id)].slice(0, 20));
    setInvoke(null);
    if (src) {
      const sizeChars = estimateInvokeChars(item);
      addBinding({
        ...src,
        sourceId: item.id,
        ...(sizeChars > 0 ? { sizeChars } : {}),
      });
      setText(text.slice(0, start) + after);
      focusAt(start);
    } else {
      const mention = `${invoke.token.trigger}${item.label} `;
      setText(text.slice(0, start) + mention + after);
      focusAt(start + mention.length);
    }
  };

  const overPromptLimit = text.trim().length > AI_MAX_PROMPT;
  const canSend =
    coworker.status === 'active' &&
    text.trim().length > 0 &&
    !overPromptLimit &&
    !budget.overBudget &&
    !streaming;

  const submit = () => {
    if (!canSend) return;
    const prompt = text.trim();
    if (isDraft) {
      const created = newConversation({ coworkerId: coworker.id });
      const ws = getWorkspace(workspaceId);
      if (ws) {
        addContextSource(created.id, { kind: 'workspace', sourceId: ws.id, name: ws.name });
      }
      addContextSource(created.id, {
        kind: 'note',
        name: coworker.name,
        detail: `coworker — ${coworker.responsibilities.forWork.slice(0, 90)}`,
      });
      for (const p of pending) {
        const { tempId: _tempId, ...rest } = p;
        void _tempId;
        addContextSource(created.id, rest);
      }
      onConversationCreated(created.id);
      setText('');
      setPending([]);
      setInvoke(null);
      sendToConversation(prompt, created.id);
      return;
    }

    setText('');
    setInvoke(null);
    sendToConversation(prompt, conversation.id);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || e.nativeEvent.isComposing) return;
    if (invoke && matches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => (c + 1) % matches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => (c - 1 + matches.length) % matches.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pickInvoke(matches[cursor]!);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setInvoke(null);
        return;
      }
    } else if (invoke && e.key === 'Escape') {
      e.preventDefault();
      setInvoke(null);
      return;
    }

    if (e.key === 'Enter') {
      if (sendKey === 'ctrl-enter') {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          submit();
        }
      } else if (!e.shiftKey) {
        e.preventDefault();
        submit();
      }
    }
  };

  /* Real starter prompts derived purely from Coworker's own brief & pinned artifacts. */
  const pinnedArtifacts = useMemo(
    () =>
      coworker.pinnedArtifactIds
        .map((id) => artifactById(id))
        .filter((a): a is NonNullable<ReturnType<typeof artifactById>> => Boolean(a)),
    [coworker.pinnedArtifactIds],
  );

  const starters = useMemo(() => {
    const list: string[] = [];
    if (pinnedArtifacts[0]) {
      list.push(`Review “${pinnedArtifacts[0].name}” against your standing brief`);
    }
    const firstWs = coworker.memberships[0]
      ? getWorkspace(coworker.memberships[0].wsId)?.name
      : null;
    if (firstWs && coworker.memberships[0]) {
      list.push(`Outline your checklist in ${firstWs} (${coworker.memberships[0].role})`);
    }
    list.push(`What inputs do you need before starting a task?`);
    return list.slice(0, 3);
  }, [pinnedArtifacts, coworker.memberships]);

  const providers = status?.providers ?? [];
  const modelLabel = selection ? selectionLabel(selection) : (status?.model ?? 'Model');
  const messages = conversation?.messages ?? [];

  return (
    <>
      <div className={s.streamScroll} ref={streamRef} data-chat-stream>
        <div className={s.streamInner}>
          {messages.length === 0 ? (
            <div className={s.welcomeStage} data-coworker-welcome>
              <span className={s.welcomePlate}>
                <CoworkerAvatar id={coworker.id} size={72} />
              </span>
              <h2 className={s.welcomeTitle}>{coworker.name}</h2>
              <p className={s.welcomeBrief}>
                {coworker.responsibilities.forWork || coworker.description}
              </p>
              <span className={s.welcomeMeta}>
                {coworker.memberships.length} workspace{coworker.memberships.length === 1 ? '' : 's'}
                {' · '}
                {pinnedArtifacts.length} pinned artifact{pinnedArtifacts.length === 1 ? '' : 's'}
                {' · '}
                Mind v{coworker.mindFramework?.version ?? 1}
              </span>

              {coworker.status === 'active' ? (
                <div className={s.starterRow}>
                  {starters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className={s.starterChip}
                      onClick={() => {
                        setText(prompt);
                        focusAt(prompt.length);
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {messages.map((message, index) => {
                const prev = index > 0 ? messages[index - 1] : null;
                const showSep = !prev || message.at - prev.at > 30 * 60_000;
                return (
                  <div key={message.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {showSep ? (
                      <span className={s.timeSep}>{formatTimeSeparator(message.at)}</span>
                    ) : null}
                    <StreamTurn
                      coworker={coworker}
                      conversation={conversation!}
                      message={message}
                      workspaceId={workspaceId}
                      isLast={index === messages.length - 1}
                      streaming={streaming === true}
                      onRegenerate={regenerate}
                    />
                  </div>
                );
              })}

              {streaming ? (
                <div className={s.liveRow} data-coworker-live>
                  <span className={s.liveAvatarClip}>
                    <CoworkerAvatar id={coworker.id} size={28} />
                  </span>
                  <span className={s.liveLabel}>Working…</span>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Bottom Floating Pill Composer */}
      <div className={s.composerFloor}>
        <div className={s.composerContainer} ref={composerRef}>
          {coworker.status !== 'active' ? (
            <div className={s.pausedBar} data-coworker-paused-bar>
              <span>
                <strong>{coworker.name}</strong> is {coworker.status} — history stays readable, new
                runs are muted.
              </span>
              <Button size="sm" onClick={onResumeCoworker}>
                Resume
              </Button>
            </div>
          ) : (
            <>
              {budget.overBudget ? (
                <BudgetGate
                  summary={budget}
                  onRemove={removeBinding}
                  onSetRange={setBindingRange}
                  onTruncateAll={truncateAllToFit}
                />
              ) : null}

              {activeSources.length > 0 ? (
                <div className={s.contextStrip} data-context-bar>
                  {activeSources.map((source) => {
                    const entry = budget.entries.find((e) => e.id === source.id);
                    return (
                      <span
                        key={source.id}
                        className={[chatCss.chip, entry?.truncated ? chatCss.chipTrimmed : '']
                          .join(' ')
                          .trim()}
                        data-kind={source.kind}
                      >
                        <span className={chatCss.chipName}>{source.name}</span>
                        {entry?.truncated ? <span className={chatCss.chipTag}>trimmed</span> : null}
                        <button
                          type="button"
                          className={chatCss.chipX}
                          aria-label={`Remove ${source.name}`}
                          onClick={() => removeBinding(source.id)}
                        >
                          <IconClose size={9} />
                        </button>
                      </span>
                    );
                  })}
                  {budget.used > 0 ? (
                    <span className={s.turnFootMeta}>
                      {formatChars(budget.used)} / {formatChars(budget.limit)}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className={s.pillBar} data-coworker-composer>
                {pickerOpen ? (
                  <div className={[s.pickerAnchor, 'glass'].join(' ')} role="dialog" aria-label="Attach context">
                    {pinnedArtifacts.length > 0 ? (
                      <>
                        <p className={s.popoverSectionTitle}>Pinned Artifacts</p>
                        {pinnedArtifacts.map((art) => (
                          <button
                            key={art.id}
                            type="button"
                            className={s.popoverItem}
                            onClick={() => {
                              addBinding({
                                kind: 'note',
                                sourceId: art.id,
                                name: art.name,
                                detail: `artifact · ${art.kind}`,
                              });
                              setPickerOpen(false);
                            }}
                          >
                            <span className={s.popoverKind}>ART</span>
                            <span className={s.popoverLabel}>{art.name}</span>
                          </button>
                        ))}
                      </>
                    ) : null}

                    <p className={s.popoverSectionTitle}>Workspace</p>
                    {workspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        className={s.popoverItem}
                        onClick={() => {
                          addBinding({ kind: 'workspace', sourceId: ws.id, name: ws.name });
                          setPickerOpen(false);
                        }}
                      >
                        <span className={s.popoverKind}>WS</span>
                        <span className={s.popoverLabel}>{ws.name}</span>
                      </button>
                    ))}

                    <p className={s.popoverSectionTitle}>Notes</p>
                    {listNotes()
                      .filter((n) => n.scope === 'personal' || n.wsId === workspaceId)
                      .slice(0, 6)
                      .map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          className={s.popoverItem}
                          onClick={() => {
                            addBinding({
                              kind: 'note',
                              sourceId: note.id,
                              name: note.title,
                              sizeChars: note.title.length + note.body.length,
                            });
                            setPickerOpen(false);
                          }}
                        >
                          <span className={s.popoverKind}>Note</span>
                          <span className={s.popoverLabel}>{note.title}</span>
                        </button>
                      ))}

                    <p className={s.popoverSectionTitle}>Files</p>
                    {filesIn(workspaceId)
                      .slice(0, 6)
                      .map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          className={s.popoverItem}
                          onClick={() => {
                            addBinding({
                              kind: 'file',
                              sourceId: file.id,
                              name: file.name,
                              sizeChars: estimateCharsFromSizeLabel(file.size),
                            });
                            setPickerOpen(false);
                          }}
                        >
                          <span className={s.popoverKind}>{file.kind.toUpperCase()}</span>
                          <span className={s.popoverLabel}>{file.name}</span>
                        </button>
                      ))}

                    {integrationsView().length > 0 ? (
                      <>
                        <p className={s.popoverSectionTitle}>Apps</p>
                        {integrationsView().map((intg) => (
                          <button
                            key={intg.id}
                            type="button"
                            className={s.popoverItem}
                            onClick={() => {
                              addBinding({
                                kind: 'integration',
                                sourceId: intg.id,
                                name: intg.account,
                                detail: 'reference only · not read',
                              });
                              setPickerOpen(false);
                            }}
                          >
                            <span className={s.popoverKind}>App</span>
                            <span className={s.popoverLabel}>{intg.account}</span>
                          </button>
                        ))}
                      </>
                    ) : null}
                  </div>
                ) : null}

                {modelOpen ? (
                  <div className={[s.modelAnchor, 'glass'].join(' ')} role="dialog" aria-label="Choose model">
                    <p className={s.popoverSectionTitle}>Model</p>
                    {providers.length === 0 ? (
                      <p className={s.gateBody} style={{ padding: '4px 6px' }}>
                        Endpoint status unavailable.
                      </p>
                    ) : (
                      providers.map((provider) => (
                        <div key={provider.id}>
                          <p className={s.popoverSectionTitle}>{provider.label}</p>
                          {provider.models.map((name) => {
                            const picked =
                              selection?.provider === provider.id && selection.model === name;
                            return (
                              <button
                                key={name}
                                type="button"
                                className={s.popoverItem}
                                disabled={!provider.configured}
                                onClick={() => {
                                  chooseAiModel({ provider: provider.id, model: name });
                                  setModelOpen(false);
                                }}
                              >
                                <span className={s.popoverLabel}>{name}</span>
                                {picked ? <IconCheck size={12} /> : null}
                              </button>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}

                <button
                  type="button"
                  className={s.pillAddBtn}
                  aria-label="Attach context"
                  aria-expanded={pickerOpen}
                  title="Attach context, artifacts, or workspace (@)"
                  onClick={() => {
                    setModelOpen(false);
                    setPickerOpen((v) => !v);
                  }}
                >
                  <IconPlus size={15} />
                </button>

                <div className={s.pillInputWrap}>
                  <textarea
                    ref={inputRef}
                    className={s.pillInput}
                    rows={1}
                    aria-label={`Message ${coworker.name}`}
                    placeholder={`Message ${coworker.name}…`}
                    value={text}
                    onCompositionStart={() => {
                      composingRef.current = true;
                    }}
                    onCompositionEnd={() => {
                      composingRef.current = false;
                    }}
                    onChange={(e) => {
                      setText(e.target.value);
                      syncInvoke(e.currentTarget);
                    }}
                    onSelect={(e) => syncInvoke(e.currentTarget)}
                    onKeyUp={(e) => syncInvoke(e.currentTarget)}
                    onKeyDown={onKeyDown}
                  />
                  {invoke ? (
                    <InvokePalette
                      items={matches}
                      cursor={Math.min(cursor, Math.max(0, matches.length - 1))}
                      onPick={pickInvoke}
                      onHover={setCursor}
                    />
                  ) : null}
                </div>

                <div className={s.pillRight}>
                  <button
                    type="button"
                    className={s.pillModelBtn}
                    aria-label="Choose model"
                    aria-expanded={modelOpen}
                    onClick={() => {
                      setPickerOpen(false);
                      setModelOpen((v) => !v);
                    }}
                  >
                    {modelLabel}
                  </button>

                  <button
                    type="button"
                    className={s.pillSendBtn}
                    aria-label={streaming ? 'Stop generating' : 'Send'}
                    disabled={!streaming && !canSend}
                    onClick={streaming ? stop : submit}
                  >
                    {streaming ? (
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                        <rect x="4" y="4" width="8" height="8" rx="1.5" />
                      </svg>
                    ) : (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ---- One conversation turn rendered in bubble + Work Block grammar -------- */

function StreamTurn({
  coworker,
  conversation,
  message,
  workspaceId,
  isLast,
  streaming,
  onRegenerate,
}: {
  coworker: Coworker;
  conversation: Conversation;
  message: Message;
  workspaceId: string;
  isLast: boolean;
  streaming: boolean;
  onRegenerate: () => void;
}) {
  useNotes();
  const spaceRecord = useSpaceOverview(workspaceId, conversation.projectId ?? null);
  const [copied, setCopied] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);

  const plainText = useMemo(() => plainTextOf(message), [message]);
  const snapshot = message.meta?.contextSnapshot;
  const drift = useMemo(
    () =>
      message.role === 'assistant'
        ? detectSnapshotDrift(snapshot)
        : { drifted: false, items: [] },
    [message.role, snapshot, spaceRecord.current.version],
  );

  const copy = () => {
    void navigator.clipboard?.writeText(plainText).then(() => {
      setCopied(true);
      pushToast({ message: 'Copied message', tone: 'plain' });
      window.setTimeout(() => setCopied(false), 1200);
    });
  };

  if (message.role === 'user') {
    const selfLower = coworker.name.toLowerCase();
    const evidence = message.blocks.filter(
      (b): b is Extract<Block, { kind: 'evidence' }> =>
        b.kind === 'evidence' && b.name.toLowerCase() !== selfLower,
    );
    return (
      <div className={s.userTurn} data-role="user">
        <div className={s.userBubble}>{plainText}</div>
        {evidence.length > 0 ? (
          <div className={s.userEvidenceRow}>
            {evidence.map((ev, i) => (
              <span key={`${ev.name}-${i}`} className={s.evidenceChip}>
                {ev.sourceType} · {ev.name}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const textBlocks = message.blocks.filter(
    (b): b is Extract<Block, { kind: 'text' }> => b.kind === 'text',
  );
  const statusBlocks = message.blocks.filter(
    (b): b is Extract<Block, { kind: 'status' }> => b.kind === 'status',
  );
  const artifactBlocks = message.blocks.filter(
    (b): b is Extract<Block, { kind: 'artifact' }> => b.kind === 'artifact',
  );
  const gateEntries = message.blocks
    .map((block, idx) => ({ block, idx }))
    .filter(
      (
        entry,
      ): entry is {
        block: Extract<Block, { kind: 'proposal' | 'diff' | 'approval' }>;
        idx: number;
      } =>
        entry.block.kind === 'proposal' ||
        entry.block.kind === 'diff' ||
        entry.block.kind === 'approval',
    );

  const hasText = textBlocks.some((b) => b.text.length > 0);
  const boundCount = snapshot?.entries.length ?? 0;

  return (
    <div className={s.assistantTurn} data-role="assistant">
      {hasText ? (
        <div className={s.assistantBubble}>
          {textBlocks.map((b, i) => (
            <MarkdownBody
              key={i}
              source={b.text}
              caret={b.streaming === true && i === textBlocks.length - 1}
            />
          ))}
        </div>
      ) : null}

      {/* Action / Status Checklist Receipt Bubble (direct nod to reference's ✓ list) */}
      {statusBlocks.length > 0 ? (
        <div className={s.receiptBubble} data-coworker-receipt>
          {statusBlocks.map((st, idx) => {
            const parts = st.label.split('→');
            return (
              <div key={idx} className={s.receiptRow}>
                <span className={s.receiptGlyph} data-state={st.state}>
                  {st.state === 'done' ? '✓' : st.state === 'failed' ? '×' : '●'}
                </span>
                {parts.length > 1 ? (
                  <span>
                    <span className={s.receiptTarget}>{parts[0]!.trim()}</span>
                    {' → '}
                    <span className={s.receiptDetail}>{parts.slice(1).join('→').trim()}</span>
                  </span>
                ) : (
                  <span>{st.label}</span>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Attributed Artifact Blocks */}
      {artifactBlocks.map((art, idx) => (
        <div key={idx} className={chatCss.code} style={{ width: '100%' }} data-artifact>
          <div className={chatCss.codeHead}>
            <span>{art.title}</span>
            <span style={{ marginLeft: 'auto' }}>{art.artifactKind}</span>
          </div>
          <pre className={chatCss.codeText}>{art.content}</pre>
        </div>
      ))}

      {/* Inline Human Gate Cards (Proposal / Diff / Approval — zero modals) */}
      {gateEntries.map(({ block, idx }) => {
        const state = block.kind === 'approval' ? block.state : block.status;
        const pendingDecision = state === 'pending' || state === 'proposed';
        return (
          <div key={idx} className={s.gateCard} data-interaction-block={block.kind}>
            <div className={s.gateHead}>
              <span className={s.gateTitle}>{block.title}</span>
              <span className={s.gateBadge} data-state={state}>
                {block.kind === 'approval' ? `${block.risk} risk · ${state}` : state}
              </span>
            </div>
            {block.kind === 'proposal' ? <p className={s.gateBody}>{block.summary}</p> : null}
            {block.kind === 'approval' ? <p className={s.gateBody}>{block.body}</p> : null}
            {block.kind === 'diff' ? (
              <pre className={s.gateDiff}>
                <span className={s.gateDiffDel}>- {block.before}</span>
                <span className={s.gateDiffAdd}>+ {block.after}</span>
              </pre>
            ) : null}
            {pendingDecision ? (
              <div className={s.gateActions}>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    decideConversationBlock(conversation.id, message.id, idx, 'accepted');
                    pushToast({ message: `Approved “${block.title}”`, tone: 'ok' });
                  }}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    decideConversationBlock(conversation.id, message.id, idx, 'rejected');
                    pushToast({ message: `Rejected “${block.title}”`, tone: 'warn' });
                  }}
                >
                  Reject
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}

      {message.error ? (
        <div className={chatCss.error} role="alert">
          <p>{message.error.message}</p>
          <p className={chatCss.errorNext}>{NEXT_STEP[message.error.kind]}</p>
          {message.error.retryable && isLast && !streaming ? (
            <div style={{ marginTop: 8 }}>
              <Button size="sm" onClick={onRegenerate}>
                Retry
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Provenance, Snapshot Drift & Write-Back Footer */}
      {message.meta ? (
        <div className={s.turnFoot}>
          <span className={s.turnFootMeta}>
            {message.meta.model} · {formatLatency(message.meta.ms)}
          </span>
          <button
            type="button"
            className={s.turnFootBtn}
            aria-expanded={snapshotOpen}
            onClick={() => setSnapshotOpen((v) => !v)}
          >
            {boundCount > 0 ? `${boundCount} bound` : 'Snapshot'}
          </button>
          {plainText.trim().length > 0 ? (
            <WriteBackMenu
              workspaceId={workspaceId}
              projectId={conversation.projectId ?? null}
              threadId={conversation.id}
              messageId={message.id}
              snapshotId={snapshot?.id}
              plainText={plainText}
            />
          ) : null}
          {drift.drifted ? (
            <button
              type="button"
              className={chatCss.driftBadge}
              onClick={() => setSnapshotOpen(true)}
            >
              Source updated
            </button>
          ) : null}
          <span className={s.turnFootActions}>
            <IconButton label={copied ? 'Copied' : 'Copy reply'} onClick={copy}>
              {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
            </IconButton>
            {isLast && !streaming ? (
              <IconButton label="Regenerate reply" onClick={onRegenerate}>
                <IconUndo size={12} />
              </IconButton>
            ) : null}
          </span>
        </div>
      ) : null}

      {snapshotOpen ? (
        <div style={{ width: '100%' }}>
          <SnapshotView snapshot={snapshot} drift={drift} />
        </div>
      ) : null}
    </div>
  );
}

/* Re-export helper for Share -> Copy thread Markdown. */
export function formatThreadMarkdown(coworker: Coworker, conversation: Conversation): string {
  const lines = [`# ${conversation.title}`, `Coworker: ${coworker.name}`, ''];
  for (const m of conversation.messages) {
    const who = m.role === 'user' ? 'You' : coworker.name;
    const text = plainTextOf(m).trim();
    if (!text) continue;
    lines.push(`**${who}**`, '', text, '');
  }
  return lines.join('\n').trim() + '\n';
}

/* Small link export used by Brief Popover. */
export function PinnedArtifactLinks({ ids }: { ids: readonly string[] }) {
  const artifacts = ids.map((id) => artifactById(id)).filter(Boolean);
  if (artifacts.length === 0) return null;
  return (
    <div className={s.briefPopChips}>
      {artifacts.map((art) => (
        <Link key={art!.id} to={routes.artifact(art!.id)} className={s.briefPopChip}>
          <span>{art!.name}</span>
        </Link>
      ))}
    </div>
  );
}
