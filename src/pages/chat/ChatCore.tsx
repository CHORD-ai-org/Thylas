import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { historyFor, streamChat } from '../../services/ai/stream';
import { captureSnapshot, detectSnapshotDrift, formatLatency } from '../../services/chat/snapshot';
import type { AiErr } from '../../lib/ai';
import { formatMessageModel } from '../../lib/models';
import { getAiEffort, useAiSelection } from '../../state/ai';
import { useNotes } from '../../state/notes';
import { useWorkspaces } from '../../state/workspaces';
import { useSpaceOverview } from '../../state/spaceOverview';
import {
  activeConversation,
  addContextSource,
  addUserMessage,
  appendDelta,
  archiveConversation,
  beginAssistantMessage,
  clearConversation,
  conversationNow,
  dropLastAssistant,
  finishAssistantMessage,
  newConversation,
  openConversation,
  removeContextSource,
  renameConversation,
  useChat,
  type Block,
  type Conversation,
} from '../../state/chat';
import { Button, IconButton } from '../../components/ui';
import { ProviderBrandIcon } from '../../components/ProviderBrandIcon';
import { IconCheck, IconChevron, IconCopy, IconPlus, IconUndo } from '../../components/icons';
import { Composer } from './Composer';
import { MarkdownBody } from './Markdown';
import { PurposePanel } from './PurposePanel';
import { SnapshotView } from './SnapshotView';
import { ThreadsMenu } from './ThreadsMenu';
import { WriteBackMenu } from './WriteBackMenu';
import s from './chat.module.css';

/**
 * ChatCore — single serene Claude.ai-inspired canvas shared by /chat and
 * ChatDock.
 *
 * Landing (0 messages): Newsreader serif headline directly above a spacious,
 * tactile Composer card centered in the canvas.
 * Active (>= 1 message): editorial prose reading column + resting Composer.
 * Threads & Purpose Space stay out of the way until summoned from the header.
 */
const controllers = new Map<string, AbortController>();

const DRAFT: Conversation = {
  id: 'draft',
  title: 'New thread',
  createdAt: 0,
  messages: [],
  context: [],
};

const NEXT_STEP: Record<AiErr['kind'], string> = {
  not_configured: 'Set the key, restart the dev server, then ask again.',
  unauthorized: 'Fix the key; this answer will not change until you do.',
  rate_limited: 'Wait for the window to pass, then ask again.',
  timeout: 'The model did not answer in time. Asking again is reasonable.',
  network: 'Check that the machine is online.',
  upstream: 'The model returned an error. Asking once more is reasonable.',
  contract: 'Nothing to retry — the reply did not match the agreed shape.',
};

function plainTextOf(message: Conversation['messages'][number]): string {
  return message.blocks
    .filter((b): b is Extract<Block, { kind: 'text' }> => b.kind === 'text')
    .map((b) => b.text)
    .join('\n\n');
}

export function ChatCore({
  embedded = false,
  headerExtra,
  onSelectThread,
  onClearRoute,
}: {
  embedded?: boolean;
  headerExtra?: React.ReactNode;
  onSelectThread?: (id: string) => void;
  onClearRoute?: () => void;
}) {
  const state = useChat();
  const conversation = activeConversation(state);
  const streamRef = useRef<HTMLDivElement>(null);

  const [threadsOpen, setThreadsOpen] = useState(false);
  const [purposeOpen, setPurposeOpen] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const selection = useAiSelection();

  const lastMessage = conversation?.messages.at(-1) ?? null;
  const streaming =
    lastMessage?.role === 'assistant' && lastMessage.blocks.some((b) => b.kind === 'text' && b.streaming);

  useEffect(() => {
    setEditingTitle(false);
    setConfirmingClear(false);
  }, [conversation?.id]);

  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    if (streaming) {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
      if (nearBottom) el.scrollTop = el.scrollHeight;
    }
  }, [conversation?.messages, streaming]);

  const send = useCallback(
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
        (chunk) => {
          appendDelta(conversationId, assistant.id, chunk);
        },
        selection,
        getAiEffort(),
      ).then((result) => {
        controllers.delete(conversationId);
        if (result.ok) {
          finishAssistantMessage(
            conversationId,
            assistant.id,
            result.stopped
              ? { stopped: true }
              : {
                  model: result.provider ? `${result.provider}/${result.model}` : result.model || 'model unknown',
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
    send(prompt, conversation.id);
  }, [conversation, send]);

  const createNewThread = () => {
    const created = newConversation();
    if (onSelectThread) onSelectThread(created.id);
    else openConversation(created.id);
  };

  const selectThread = (id: string) => {
    if (onSelectThread) onSelectThread(id);
    else openConversation(id);
  };

  const startHeaderRename = () => {
    if (!conversation) return;
    setThreadsOpen(false);
    setTitleDraft(conversation.title);
    setEditingTitle(true);
  };

  const commitHeaderRename = () => {
    if (conversation && titleDraft.trim()) renameConversation(conversation.id, titleDraft);
    setEditingTitle(false);
  };

  const isEmpty = !conversation || conversation.messages.length === 0;
  const currentConv = conversation ?? DRAFT;
  const workspaces = useWorkspaces();
  const boundWs = currentConv.context.find((c) => c.kind === 'workspace');
  const activeWorkspaceId =
    boundWs?.sourceId ??
    workspaces.find((w) => w.name === boundWs?.name)?.id ??
    workspaces[0]?.id ??
    'personal';

  const spaceRecord = useSpaceOverview(activeWorkspaceId, conversation?.projectId ?? null);
  const purposeBound = currentConv.context.some((c) => c.kind === 'purpose');

  const toggleBindPurpose = (scopeKey: string, sizeChars: number) => {
    if (!conversation) return;
    const existing = conversation.context.find((c) => c.kind === 'purpose');
    if (existing) {
      removeContextSource(conversation.id, existing.id);
      return;
    }
    addContextSource(conversation.id, {
      kind: 'purpose',
      sourceId: scopeKey,
      name: 'Purpose Space',
      ...(sizeChars > 0 ? { sizeChars } : {}),
    });
  };

  const composerElement = (
    <Composer
      draft={!conversation}
      landing={isEmpty}
      conversation={currentConv}
      streaming={streaming === true}
      onSend={(text, binds) => {
        if (!conversation) {
          const created = newConversation();
          for (const bind of binds) addContextSource(created.id, bind);
          if (onSelectThread) onSelectThread(created.id);
          send(text, created.id);
          return;
        }
        for (const bind of binds) addContextSource(conversation.id, bind);
        send(text, conversation.id);
      }}
      onStop={stop}
    />
  );

  return (
    <div
      className={s.canvasShell}
      data-chat-embedded={embedded || undefined}
      data-chat-empty={!conversation || undefined}
    >
      <div className={s.chat}>
        <header className={[s.header, isEmpty ? s.headerQuiet : ''].join(' ').trim()}>
          <div className={s.headerLeft}>
            {conversation && editingTitle ? (
              <input
                className={s.headerTitleInput}
                value={titleDraft}
                autoFocus
                aria-label="Thread title"
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitHeaderRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitHeaderRename();
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
              />
            ) : (
              <button
                type="button"
                className={s.threadSwitcher}
                aria-expanded={threadsOpen}
                onClick={() => setThreadsOpen((v) => !v)}
                onDoubleClick={conversation ? startHeaderRename : undefined}
                title={conversation ? `${conversation.title} (click for threads · double-click to rename)` : 'Switch or create thread'}
                data-threads-trigger
              >
                <span className={s.threadSwitcherText}>
                  {conversation ? conversation.title : 'New thread'}
                </span>
                <IconChevron size={12} dir={threadsOpen ? 'down' : 'right'} />
              </button>
            )}

            <IconButton label="New thread" onClick={createNewThread} data-new-thread-btn>
              <IconPlus size={14} />
            </IconButton>

            {conversation?.archivedAt ? (
              <button
                type="button"
                className={s.archivedPill}
                title="Click to restore thread"
                onClick={() => archiveConversation(conversation.id, false)}
              >
                Archived · Restore
              </button>
            ) : null}

            {threadsOpen ? (
              <ThreadsMenu
                conversations={state.conversations}
                activeId={conversation?.id ?? null}
                onSelect={selectThread}
                onNew={createNewThread}
                onDeleteActive={() => onClearRoute?.()}
                onClose={() => setThreadsOpen(false)}
              />
            ) : null}
          </div>

          <div className={s.headerActions}>
            {conversation && conversation.messages.length > 0 ? (
              confirmingClear ? (
                <span role="group" aria-label="Clear conversation" className={s.inlineConfirm}>
                  <span className={s.hint}>Clear?</span>
                  <Button
                    size="sm"
                    onClick={() => {
                      clearConversation(conversation.id);
                      setConfirmingClear(false);
                    }}
                  >
                    Clear
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmingClear(false)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <button
                  type="button"
                  className={s.headerPill}
                  onClick={() => setConfirmingClear(true)}
                >
                  Clear
                </button>
              )
            ) : null}

            <button
              type="button"
              className={[
                s.headerPill,
                purposeOpen ? s.headerPillActive : '',
                purposeBound ? s.headerPillBound : '',
              ]
                .join(' ')
                .trim()}
              aria-expanded={purposeOpen}
              onClick={() => setPurposeOpen((v) => !v)}
              data-inspector-toggle
            >
              {purposeBound ? <span className={s.accentDot} aria-hidden /> : null}
              <span>Purpose</span>
              {spaceRecord.current.version > 0 ? (
                <span className={s.headerPillMeta}>v{spaceRecord.current.version}</span>
              ) : null}
            </button>

            {headerExtra}
          </div>
        </header>

        {embedded && purposeOpen ? (
          <div className={s.dockPurposeDrawer}>
            <PurposePanel
              workspaceId={activeWorkspaceId}
              projectId={conversation?.projectId ?? null}
              bound={purposeBound}
              onToggleBind={conversation ? toggleBindPurpose : undefined}
              onClose={() => setPurposeOpen(false)}
            />
          </div>
        ) : null}

        {isEmpty ? (
          <div className={s.landingStage} data-chat-stream>
            <div className={s.landingHero}>
              <h1 className={s.landingTitle}>Ask about this workspace.</h1>
              <div className={s.landingComposer}>{composerElement}</div>
            </div>
          </div>
        ) : (
          <>
            <div className={s.stream} ref={streamRef} data-chat-stream>
              <div className={s.thread}>
                {conversation.messages.map((message, index) => (
                  <Turn
                    key={message.id}
                    message={message}
                    workspaceId={activeWorkspaceId}
                    projectId={conversation.projectId ?? null}
                    threadId={conversation.id}
                    isLast={index === conversation.messages.length - 1}
                    streaming={streaming === true}
                    onRegenerate={regenerate}
                  />
                ))}
              </div>
            </div>

            <div className={s.composerFloor}>{composerElement}</div>
          </>
        )}
      </div>

      {!embedded && purposeOpen ? (
        <aside className={s.purposeSheet} aria-label="Purpose Space" data-thread-inspector>
          <PurposePanel
            workspaceId={activeWorkspaceId}
            projectId={conversation?.projectId ?? null}
            bound={purposeBound}
            onToggleBind={conversation ? toggleBindPurpose : undefined}
            onClose={() => setPurposeOpen(false)}
          />
        </aside>
      ) : null}
    </div>
  );
}

/* ---- one turn --------------------------------------------------------------- */

function Turn({
  message,
  workspaceId,
  projectId,
  threadId,
  isLast,
  streaming,
  onRegenerate,
}: {
  message: Conversation['messages'][number];
  workspaceId: string;
  projectId: string | null;
  threadId: string;
  isLast: boolean;
  streaming: boolean;
  onRegenerate: () => void;
}) {
  useNotes();
  const spaceRecord = useSpaceOverview(workspaceId, projectId);
  const [copied, setCopied] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const plainText = useMemo(() => plainTextOf(message), [message]);
  const snapshot = message.meta?.contextSnapshot;
  const drift = useMemo(
    () => (message.role === 'assistant' ? detectSnapshotDrift(snapshot) : { drifted: false, items: [] }),
    [message.role, snapshot, spaceRecord.current.version],
  );

  const copy = () => {
    void navigator.clipboard?.writeText(plainText).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    });
  };

  const empty =
    message.role === 'assistant' &&
    plainText === '' &&
    message.blocks.some((b) => b.kind === 'text' && b.streaming);

  const boundCount = snapshot?.entries.length ?? 0;

  if (message.role === 'user') {
    return (
      <div className={s.turn} data-role="user" data-message-role="user">
        <div className={s.userBubble}>
          {message.blocks.map((block, index) => (
            <MessageBlock key={index} block={block} caret={false} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.turn} data-role="assistant" data-message-role="assistant">
      <div className={s.turnHead}>
        <span className={s.assistantLabel}>Assistant</span>
        <span className={s.turnActions}>
          <IconButton label={copied ? 'Copied' : 'Copy message'} onClick={copy}>
            {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
          </IconButton>
          {isLast && !streaming ? (
            <IconButton label="Regenerate answer" onClick={onRegenerate} data-regenerate>
              <IconUndo size={12} />
            </IconButton>
          ) : null}
        </span>
      </div>

      <div className={s.blocks}>
        {empty ? <span className={s.statusLine}>Thinking…</span> : null}
        {message.blocks.map((block, index) => (
          <MessageBlock
            key={index}
            block={block}
            caret={block.kind === 'text' && block.streaming === true && index === message.blocks.length - 1}
          />
        ))}
        {message.meta ? (
          <div className={s.footRow}>
            {(() => {
              const badge = formatMessageModel(message.meta.model);
              return (
                <span className={s.foot} title={badge.raw}>
                  {badge.provider ? (
                    <ProviderBrandIcon provider={badge.provider} size={12} />
                  ) : null}
                  <span>{badge.label}</span>
                  <span>·</span>
                  <span>{formatLatency(message.meta.ms)}</span>
                </span>
              );
            })()}
            <button
              type="button"
              className={s.footBtn}
              aria-expanded={snapshotOpen}
              onClick={() => setSnapshotOpen((v) => !v)}
              data-snapshot-toggle
            >
              {boundCount > 0 ? `${boundCount} bound` : 'Snapshot'}
            </button>
            {plainText.trim().length > 0 ? (
              <WriteBackMenu
                workspaceId={workspaceId}
                projectId={projectId}
                threadId={threadId}
                messageId={message.id}
                snapshotId={snapshot?.id}
                plainText={plainText}
              />
            ) : null}
            {drift.drifted ? (
              <button
                type="button"
                className={s.driftBadge}
                onClick={() => setSnapshotOpen(true)}
                data-drift-badge
              >
                Source updated
              </button>
            ) : null}
          </div>
        ) : null}
        {snapshotOpen ? <SnapshotView snapshot={snapshot} drift={drift} /> : null}
        {message.error ? (
          <div className={s.error} role="alert">
            <p>{message.error.message}</p>
            <p className={s.errorNext}>{NEXT_STEP[message.error.kind]}</p>
            {message.error.retryable && isLast && !streaming ? (
              <div style={{ marginTop: 8 }}>
                <Button size="sm" onClick={onRegenerate}>
                  Regenerate
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MessageBlock({ block, caret }: { block: Block; caret: boolean }) {
  if (block.kind === 'text') {
    return <MarkdownBody source={block.text} caret={caret} />;
  }
  if (block.kind === 'evidence') {
    return (
      <div className={s.evidenceRow}>
        <span className={s.evidence} title={block.sourceType}>
          {block.sourceType} · {block.name}
        </span>
      </div>
    );
  }
  if (block.kind === 'status') {
    return <span className={s.statusLine}>{block.label}</span>;
  }
  if (block.kind === 'artifact') {
    return (
      <div className={s.code} data-artifact>
        <div className={s.codeHead}>
          <span>{block.title}</span>
        </div>
        <pre className={s.codeText}>{block.content}</pre>
      </div>
    );
  }
  return <InteractionStub block={block} />;
}

function InteractionStub({
  block,
}: {
  block: Extract<Block, { kind: 'source-picker' | 'candidates' | 'proposal' | 'diff' | 'approval' }>;
}) {
  const meta =
    block.kind === 'source-picker'
      ? `${block.options.length} sources · ${block.selected.length} selected`
      : block.kind === 'candidates'
        ? `${block.candidateIds.length} candidates`
        : block.kind === 'proposal' || block.kind === 'diff'
          ? block.status
          : block.kind === 'approval'
            ? `${block.risk} risk · ${block.state}`
            : '';
  return (
    <div className={s.evidenceRow} data-interaction-block={block.kind}>
      <span className={s.evidence} title={meta}>
        {block.title} · {meta}
      </span>
    </div>
  );
}
