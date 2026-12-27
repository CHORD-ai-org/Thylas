import { useEffect, useMemo, useRef, useState } from 'react';
import { AI_MAX_PROMPT, selectionLabel, type AiStatusBody } from '../../lib/ai';
import {
  CONTEXT_MAX_CHARS,
  estimateCharsFromSizeLabel,
  evaluateBudget,
  fitRangesToLimit,
  formatChars,
  type BudgetRange,
  type BudgetSourceInput,
} from '../../lib/context-budget';
import { boardsIn, filesIn } from '../../data/selectors';
import { listNotes } from '../../state/notes';
import { useWorkspaces } from '../../state/workspaces';
import { integrationsView, useConnect } from '../../state/connect';
import { chooseAiModel, useAiSelection, useAiStatus } from '../../state/ai';
import { useAppSettings } from '../../state/settings';
import {
  addContextSource,
  removeContextSource,
  updateContextSource,
  type ContextSource,
  type Conversation,
} from '../../state/chat';
import { parseInvokeToken, toContextSource, type InvokeItem, type InvokeToken } from '../../lib/invoke';
import { InvokePalette, invokeItems, useInvokeItems } from './InvokePalette';
import { BudgetGate } from './BudgetGate';
import { IconCheck, IconClose, IconPlus } from '../../components/icons';
import s from './chat.module.css';

/**
 * Claude.ai-inspired traditional Composer:
 * - One generous, tactile writing card (--bg-surface + subtle --rim-strong).
 * - Zero instructional clutter; bound sources appear cleanly as top chips only.
 * - Single `+` context button in bottom-left toolbar (draft & active alike).
 * - Quiet budget meter when sources are bound; inline BudgetGate if over limit.
 * - Signature squircle ember Send button with upward arrow.
 */

type DraftBinding = Omit<ContextSource, 'id'> & { tempId: string };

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

export function Composer({
  conversation,
  streaming,
  onSend,
  onStop,
  draft = false,
  landing = false,
}: {
  conversation: Conversation;
  streaming: boolean;
  onSend: (text: string, binds: Omit<ContextSource, 'id'>[]) => void;
  onStop: () => void;
  draft?: boolean;
  landing?: boolean;
}) {
  useConnect();
  const { sendKey } = useAppSettings();

  const [text, setText] = useState('');
  const status: AiStatusBody | null = useAiStatus();
  const selection = useAiSelection();
  const [contextOpen, setContextOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  /* ---- invocation ---- */
  const [invoke, setInvoke] = useState<{ token: InvokeToken; caret: number } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [pending, setPending] = useState<DraftBinding[]>([]);
  const [usage, setUsage] = useState<string[]>([]);
  const items = useInvokeItems();
  const workspaces = useWorkspaces();

  useEffect(() => {
    if (!contextOpen && !modelOpen) return;
    const onDown = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setContextOpen(false);
        setModelOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextOpen(false);
        setModelOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [contextOpen, modelOpen]);

  const activeSources = useMemo(
    () =>
      draft
        ? pending.map((p) => ({
            id: p.tempId,
            kind: p.kind,
            name: p.name,
            sourceId: p.sourceId,
            detail: p.detail,
            sizeChars: p.sizeChars,
            range: p.range,
          }))
        : conversation.context,
    [draft, pending, conversation.context],
  );

  const budgetInputs = useMemo(() => toBudgetInputs(activeSources), [activeSources]);
  const budget = useMemo(() => evaluateBudget(budgetInputs, CONTEXT_MAX_CHARS), [budgetInputs]);

  const overPromptLimit = text.trim().length > AI_MAX_PROMPT;
  const canSend = text.trim().length > 0 && !overPromptLimit && !budget.overBudget && !streaming;

  const scope = useMemo(() => {
    const bound = activeSources.find((c) => c.kind === 'workspace');
    if (bound?.sourceId) return bound.sourceId;
    return workspaces.find((w) => w.name === bound?.name)?.id ?? workspaces[0]?.id ?? 'personal';
  }, [activeSources, workspaces]);

  const matches = useMemo(
    () =>
      invoke
        ? invokeItems(
            {
              token: invoke.token.query,
              group: invoke.token.trigger === '/' ? 'action' : 'all',
              scope,
            },
            items,
            usage,
          )
        : [],
    [invoke, items, usage, scope],
  );

  const syncInvoke = (el: HTMLTextAreaElement) => {
    const token = parseInvokeToken(el.value, el.selectionStart ?? el.value.length);
    setInvoke(token ? { token, caret: el.selectionStart ?? el.value.length } : null);
    setCursor(0);
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const minH = landing ? 48 : 26;
    el.style.height = 'auto';
    el.style.height = `${Math.min(220, Math.max(minH, el.scrollHeight))}px`;
  }, [text, conversation.id, landing]);

  const focusAt = (position: number) => {
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(position, position);
    });
  };

  const addBinding = (source: Omit<ContextSource, 'id'>) => {
    if (draft) {
      setPending((prev) =>
        prev.some((p) =>
          source.sourceId
            ? p.kind === source.kind && p.sourceId === source.sourceId
            : p.kind === source.kind && p.name === source.name,
        )
          ? prev
          : [...prev, { ...source, tempId: `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` }],
      );
      return;
    }
    addContextSource(conversation.id, source);
  };

  const removeBinding = (id: string) => {
    if (draft) {
      setPending((prev) => prev.filter((p) => p.tempId !== id));
      return;
    }
    removeContextSource(conversation.id, id);
  };

  const setBindingRange = (id: string, range: BudgetRange) => {
    if (draft) {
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

  const setWorkspace = (name: string, wsId: string) => {
    const existing = activeSources.find((c) => c.kind === 'workspace');
    if (existing) removeBinding(existing.id);
    addBinding({ kind: 'workspace', name, sourceId: wsId });
    setContextOpen(false);
  };

  const pick = (id: string) => {
    const item = matches.find((m) => `${m.group}:${m.id}` === id) ?? matches[cursor];
    if (!item || !invoke) return;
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

  const submit = () => {
    if (!canSend) return;
    const binds: Omit<ContextSource, 'id'>[] = draft
      ? pending.map(({ tempId: _tempId, ...rest }) => {
          void _tempId;
          return rest;
        })
      : [];
    onSend(text.trim(), binds);
    setText('');
    setPending([]);
    setInvoke(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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
        pick(`${matches[cursor]!.group}:${matches[cursor]!.id}`);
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

  const providers = status?.providers ?? [];
  const model = selection ? selectionLabel(selection) : (status?.model ?? null);

  return (
    <div
      ref={cardRef}
      className={[s.composer, landing ? s.composerLanding : ''].join(' ').trim()}
      data-composer-card
    >
      <div className={s.composerInner}>
        {budget.overBudget ? (
          <BudgetGate
            summary={budget}
            onRemove={removeBinding}
            onSetRange={setBindingRange}
            onTruncateAll={truncateAllToFit}
          />
        ) : null}

        <div
          className={[s.contextBar, activeSources.length === 0 ? s.contextBarBare : ''].join(' ')}
          data-context-bar
        >
          {activeSources.map((source) => {
            const entry = budget.entries.find((e) => e.id === source.id);
            const title = entry?.truncated
              ? `${source.name} · ${entry.truncationReason}`
              : source.detail ?? (entry && entry.totalChars > 0 ? `${formatChars(entry.usedChars)} chars` : undefined);
            return (
              <span
                key={source.id}
                className={[s.chip, entry?.truncated ? s.chipTrimmed : ''].join(' ').trim()}
                data-kind={source.kind}
                title={title}
              >
                <span className={s.chipName}>{source.name}</span>
                {entry?.truncated ? <span className={s.chipTag}>trimmed</span> : null}
                <button
                  type="button"
                  className={s.chipX}
                  aria-label={`Remove ${source.name} from context`}
                  onClick={() => removeBinding(source.id)}
                >
                  <IconClose size={9} />
                </button>
              </span>
            );
          })}

          {contextOpen ? (
            <ContextPickerPopover
              workspaces={workspaces}
              activeSources={activeSources}
              onPickWorkspace={setWorkspace}
              onPickSource={(src) => {
                addBinding(src);
                setContextOpen(false);
              }}
              onClose={() => setContextOpen(false)}
            />
          ) : null}
        </div>

        <div className={s.inputWrap}>
          <textarea
            ref={inputRef}
            className={s.input}
            aria-label="Message"
            placeholder={streaming ? 'Generating…' : 'How can I help you think through this?'}
            rows={landing ? 2 : 1}
            value={text}
            data-composer-input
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
              onPick={(item) => pick(`${item.group}:${item.id}`)}
              onHover={setCursor}
            />
          ) : null}
        </div>

        <div className={s.composerFoot}>
          <div className={s.composerLeft}>
            <button
              type="button"
              className={s.composerAdd}
              aria-label="Add context"
              title="Add context (@)"
              aria-expanded={contextOpen}
              onClick={() => {
                setModelOpen(false);
                setContextOpen((v) => !v);
              }}
              data-composer-add
              data-context-add
            >
              <IconPlus size={15} />
            </button>

            {budget.used > 0 ? (
              <span
                className={s.budgetMeter}
                data-budget-state={budget.overBudget ? 'over' : budget.nearLimit ? 'warn' : 'ok'}
                title="Bound context characters (separate from the 8,000-char prompt limit)"
                data-budget-meter
              >
                {formatChars(budget.used)} / {formatChars(budget.limit)}
              </span>
            ) : null}

            {overPromptLimit ? (
              <span className={s.count} data-over>
                {text.trim().length} / {AI_MAX_PROMPT}
              </span>
            ) : null}
          </div>

          <span className={s.right}>
            {text.trim().length > 6000 && !overPromptLimit ? (
              <span className={s.count}>{text.trim().length}</span>
            ) : null}

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={s.modelBtn}
                onClick={() => {
                  setContextOpen(false);
                  setModelOpen((v) => !v);
                }}
                aria-expanded={modelOpen}
                aria-label="Model"
                data-model-btn
              >
                {model ?? 'endpoint unknown'}
              </button>
              {modelOpen ? (
                <div className={s.modelPopover} role="group" aria-label="Model" data-model-popover>
                  <p className={s.popoverTitle}>Model</p>
                  {providers.length === 0 ? (
                    <p className={s.popoverNote}>
                      The endpoint could not be reached to report its providers.
                    </p>
                  ) : (
                    providers.map((provider) => (
                      <div key={provider.id}>
                        <p className={s.modelGroup}>{provider.label}</p>
                        {provider.models.map((name) => {
                          const picked = selection?.provider === provider.id && selection.model === name;
                          return (
                            <button
                              key={name}
                              type="button"
                              className={s.modelRow}
                              disabled={!provider.configured}
                              title={
                                provider.configured
                                  ? undefined
                                  : `${provider.label} has no key on this server.`
                              }
                              onClick={() => {
                                chooseAiModel({ provider: provider.id, model: name });
                                setModelOpen(false);
                              }}
                            >
                              {name}
                              {picked ? <span className={s.modelCheck}><IconCheck size={12} /></span> : null}
                            </button>
                          );
                        })}
                        {!provider.configured ? (
                          <p className={s.modelNote}>Not configured on this server.</p>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className={s.send}
              data-streaming={streaming || undefined}
              onClick={streaming ? onStop : submit}
              disabled={!streaming && !canSend}
              aria-label={streaming ? 'Stop generating' : 'Send'}
              title={
                streaming
                  ? 'Stop'
                  : budget.overBudget
                    ? 'Resolve context budget before sending'
                    : 'Send (Enter)'
              }
            >
              {streaming ? (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                  <rect x="4" y="4" width="8" height="8" rx="1.5" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8" />
                </svg>
              )}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}

/* ---- context picker popover ----------------------------------------------- */

function ContextPickerPopover({
  workspaces,
  activeSources,
  onPickWorkspace,
  onPickSource,
  onClose,
}: {
  workspaces: ReturnType<typeof useWorkspaces>;
  activeSources: readonly { kind: ContextSource['kind']; name: string; sourceId?: string }[];
  onPickWorkspace: (name: string, wsId: string) => void;
  onPickSource: (source: Omit<ContextSource, 'id'>) => void;
  onClose: () => void;
}) {
  const workspaceSource = activeSources.find((c) => c.kind === 'workspace');
  const currentWs =
    (workspaceSource?.sourceId
      ? workspaces.find((w) => w.id === workspaceSource.sourceId)
      : workspaces.find((w) => w.name === workspaceSource?.name)) ?? workspaces[0];

  return (
    <div className={s.popover} data-context-popover>
      <div className={s.popoverHead}>
        <p className={s.popoverTitle}>Workspace</p>
        <button type="button" className={s.chipX} aria-label="Close context picker" onClick={onClose}>
          <IconClose size={10} />
        </button>
      </div>
      {workspaces.map((ws) => {
        const selected = workspaceSource?.sourceId
          ? workspaceSource.sourceId === ws.id
          : workspaceSource?.name === ws.name;
        return (
          <button
            key={ws.id}
            type="button"
            className={s.popoverRow}
            onClick={() => onPickWorkspace(ws.name, ws.id)}
          >
            <span className={s.popoverKind}>WS</span>
            <span className={s.convTitle}>{ws.name}</span>
            {selected ? <span className={s.modelCheck}><IconCheck size={12} /></span> : null}
          </button>
        );
      })}

      {currentWs ? (
        <>
          <p className={s.popoverTitle} style={{ paddingTop: 10 }}>Notes</p>
          {listNotes()
            .filter((n) => n.scope === 'personal' || n.wsId === currentWs.id)
            .slice(0, 8)
            .map((note) => {
              const sizeChars = note.title.length + note.body.length;
              return (
                <button
                  key={note.id}
                  type="button"
                  className={s.popoverRow}
                  onClick={() => onPickSource({ kind: 'note', sourceId: note.id, name: note.title, sizeChars })}
                >
                  <span className={s.popoverKind}>Note</span>
                  <span className={s.convTitle}>{note.title}</span>
                  <span className={s.popoverSize}>{formatChars(sizeChars)}</span>
                </button>
              );
            })}

          <p className={s.popoverTitle} style={{ paddingTop: 10 }}>Files</p>
          {filesIn(currentWs.id)
            .slice(0, 8)
            .map((file) => {
              const sizeChars = estimateCharsFromSizeLabel(file.size);
              return (
                <button
                  key={file.id}
                  type="button"
                  className={s.popoverRow}
                  onClick={() => onPickSource({ kind: 'file', sourceId: file.id, name: file.name, sizeChars })}
                >
                  <span className={s.popoverKind}>{file.kind.toUpperCase()}</span>
                  <span className={s.convTitle}>{file.name}</span>
                  <span className={s.popoverSize}>{file.size}</span>
                </button>
              );
            })}

          {boardsIn(currentWs.id).length > 0 ? (
            <>
              <p className={s.popoverTitle} style={{ paddingTop: 10 }}>Boards</p>
              {boardsIn(currentWs.id).map((board) => {
                const sizeChars = Math.max(120, board.name.length + board.cards * 80);
                return (
                  <button
                    key={board.id}
                    type="button"
                    className={s.popoverRow}
                    onClick={() => onPickSource({ kind: 'board', sourceId: board.id, name: board.name, sizeChars })}
                  >
                    <span className={s.popoverKind}>Board</span>
                    <span className={s.convTitle}>{board.name}</span>
                    <span className={s.popoverSize}>{formatChars(sizeChars)}</span>
                  </button>
                );
              })}
            </>
          ) : null}
        </>
      ) : null}

      <p className={s.popoverTitle} style={{ paddingTop: 10 }}>Apps</p>
      {integrationsView().length === 0 ? (
        <p className={s.popoverNote}>Nothing connected.</p>
      ) : (
        integrationsView().map((integration) => (
          <button
            key={integration.id}
            type="button"
            className={s.popoverRow}
            onClick={() =>
              onPickSource({
                kind: 'integration',
                sourceId: integration.id,
                name: integration.account,
                detail: 'reference only · not read',
              })
            }
          >
            <span className={s.popoverKind}>App</span>
            <span className={s.convTitle}>{integration.account}</span>
            <span className={s.popoverSize}>ref</span>
          </button>
        ))
      )}
    </div>
  );
}
