import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { routes } from '../lib/routes';
import {
  STATE_LABEL,
  STATE_TONE,
  getFile,
  getWorkspace,
  needsInput,
  pendingLede,
  recent,
  runningNow,
} from '../data/selectors';
import type { FileKind, Process, RecentItem, RecentKind } from '../data/types';
import { USER } from '../data/mock';
import { AI_MAX_PROMPT, type AiErr } from '../lib/ai';
import { ask } from '../services/ai/client';
import type { Answer } from '../services/ai/types';
import { useAiSelection, useAiStatus } from '../state/ai';
import { useWorkspaces } from '../state/workspaces';
import { WorkspaceGrid } from './workspaces/WorkspaceGrid';
import {
  Button,
  EmptyState,
  NoteGlyph,
  ProcessGlyph,
  StatusDot,
  TypeGlyph,
} from '../components/ui';
import { IconArrow, IconBoards, IconChevron, IconClose, IconStop } from '../components/icons';
import { ModelSwitcher } from '../shell/ModelSwitcher';
import { PlainLayout } from '../shell/layouts';
import g from '../styles/grammar.module.css';
import s from './overview.module.css';

const KIND_LABEL: Record<RecentKind, string> = {
  file: 'File',
  note: 'Note',
  board: 'Whiteboard',
  process: 'Process',
};

const ARTIFACT_DOT_COLOR: Record<string, string> = {
  pdf: '#E85D4A',
  txt: '#3B82F6',
  md: '#3B82F6',
  csv: '#4F9E68',
  parquet: '#8B7AE0',
  json: '#D8A657',
  png: '#5FA8A5',
  board: '#6D8F68',
  note: '#5B8DEF',
};

/** One date line, stable for the day. */
function today(): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
}

/** The question that put a run into needs_input, not the last tool log line. */
function question(run: Process): string {
  const state = [...run.events].reverse().find((e) => e.kind === 'state');
  const text = (state ?? run.events[run.events.length - 1])?.text ?? '';
  return text.split(' · ')[1] ?? text ?? 'asked a question';
}

function glyph(item: RecentItem) {
  if (item.kind === 'file') return <TypeGlyph kind={getFile(item.id)?.kind ?? 'txt'} />;
  if (item.kind === 'note') return <NoteGlyph />;
  if (item.kind === 'process') return <ProcessGlyph />;
  return <IconBoards size={13} />;
}

function artifactTag(kind: 'file' | 'note' | 'board', label: string, id?: string): { tag: string; color: string } {
  if (kind === 'board') return { tag: 'BOARD', color: ARTIFACT_DOT_COLOR.board! };
  if (kind === 'note') return { tag: 'NOTE', color: ARTIFACT_DOT_COLOR.note! };
  const fromStore = getFile(id ?? '')?.kind;
  const ext = label.split('.').pop()?.toLowerCase();
  const inferred: FileKind =
    fromStore ??
    (ext === 'parquet' || ext === 'csv' || ext === 'pdf' || ext === 'md' || ext === 'json' || ext === 'png'
      ? ext
      : 'txt');
  return { tag: inferred.toUpperCase(), color: ARTIFACT_DOT_COLOR[inferred] ?? '#8E8E93' };
}

type AskState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'done'; answer: Answer }
  | { status: 'error'; error: AiErr };

const NEXT_STEP: Record<AiErr['kind'], string> = {
  not_configured: 'Set the key, restart the dev server, then ask again.',
  unauthorized: 'Fix the key; this answer will not change until you do.',
  rate_limited: 'Wait for the window to pass, then ask again.',
  timeout: 'The model did not answer in time. Asking again is reasonable.',
  network: 'Check that the machine is online.',
  upstream: 'The model returned an error. Asking once more is reasonable.',
  contract: 'Nothing to retry — the reply did not match the agreed shape.',
};

function AnswerText({ text }: { text: string }) {
  return (
    <>
      {text.split('```').map((part, i) =>
        i % 2 === 1 ? (
          <pre key={i} className={s.codeBlock}>
            {part.replace(/^[\w-]*\n/, '').replace(/\s+$/, '')}
          </pre>
        ) : part.trim() ? (
          <p key={i} className={s.answerPara}>
            {part.trim()}
          </p>
        ) : null,
      )}
    </>
  );
}

function AiPanel({
  state,
  canRetry,
  onStop,
  onRetry,
}: {
  state: AskState;
  canRetry: boolean;
  onStop: () => void;
  onRetry: () => void;
}) {
  if (state.status === 'idle') return null;

  if (state.status === 'sending') {
    return (
      <div className={s.askSending} aria-busy="true">
        <div className={s.askBars} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className={s.askSendingFoot}>
          <p className={s.askNote}>Waiting for one answer…</p>
          <Button size="sm" variant="ghost" onClick={onStop}>
            Stop
          </Button>
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className={s.askError}>
        <p className={g.banner} role="alert">
          {state.error.message}
        </p>
        <p className={s.askNote}>{NEXT_STEP[state.error.kind]}</p>
        {state.error.retryable && canRetry ? (
          <Button size="sm" onClick={onRetry}>
            Ask again
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={s.askAnswer}>
      <div className={s.answerBody} aria-live="polite">
        <AnswerText text={state.answer.text} />
      </div>
      <p className={s.answerFoot}>
        {state.answer.provider
          ? `${state.answer.provider}/${state.answer.model}`
          : state.answer.model}{' '}
        · dev endpoint · {state.answer.ms} ms
      </p>
    </div>
  );
}

/**
 * Calm horizontal active-run instrument card.
 * Replaces the old tilted stacked deck + radial glow + bright-grey thumbnails
 * with a crisp dark surface, compact latest events, and color-coded output chips.
 */
function LiveRunCard({
  run,
  onOpen,
  onOpenArtifact,
}: {
  run: Process;
  onOpen: () => void;
  onOpenArtifact: (route: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleEvents = expanded ? run.events.slice(-7) : run.events.slice(-3);
  const hiddenCount = Math.max(0, Math.min(run.events.length, 7) - 3);
  const wsName = getWorkspace(run.wsId)?.name ?? 'Workspace';

  const artifactRoute = (a: Process['artifacts'][number]): string | null => {
    if (!a.id) return null;
    if (a.kind === 'file') return routes.file(run.wsId, a.id);
    if (a.kind === 'board') return routes.board(run.wsId, a.id);
    if (a.kind === 'note') return routes.note(a.id);
    return null;
  };

  return (
    <article className={s.runCard} aria-label={`Live run ${run.name}`}>
      <header className={s.runHead}>
        <div className={s.runIdentity}>
          <span className={s.runState}>
            <StatusDot tone="live" pulse />
            Live
          </span>
          <span className={s.runName}>{run.name}</span>
          <span className={s.runBadge}>{run.type}</span>
          <span className={s.runScope}>{wsName}</span>
        </div>
        <div className={s.runHeadRight}>
          <span className={s.runElapsed}>{run.activity}</span>
          <button type="button" className={s.runOpenBtn} onClick={onOpen}>
            Open run
            <IconChevron size={11} />
          </button>
        </div>
      </header>

      <ol className={s.timeline}>
        {visibleEvents.map((event) => (
          <li key={`${event.t}-${event.text}`} className={s.tlRow} data-kind={event.kind}>
            <span className={s.tlTime}>{event.t}</span>
            <span className={s.tlMark} aria-hidden="true" />
            <span className={s.tlText} title={event.text}>
              {event.text}
            </span>
            <span className={s.tlMeta}>{event.meta}</span>
          </li>
        ))}
      </ol>

      <footer className={s.runFoot}>
        <div className={s.outputChips}>
          <span className={s.outputLabel}>Output ({run.artifacts.length})</span>
          {run.artifacts.slice(0, 3).map((artifact) => {
            const { tag, color } = artifactTag(artifact.kind, artifact.label, artifact.id);
            const to = artifactRoute(artifact);
            return to ? (
              <button
                key={artifact.label}
                type="button"
                className={s.outputChip}
                onClick={() => onOpenArtifact(to)}
                title={artifact.label}
              >
                <span className={s.outputTag} style={{ color }}>
                  {tag}
                </span>
                <span className={s.outputChipName}>{artifact.label}</span>
              </button>
            ) : (
              <span key={artifact.label} className={s.outputChip} title={artifact.label}>
                <span className={s.outputTag} style={{ color }}>
                  {tag}
                </span>
                <span className={s.outputChipName}>{artifact.label}</span>
              </span>
            );
          })}
          {run.artifacts.length > 3 ? (
            <button type="button" className={s.outputMore} onClick={onOpen}>
              +{run.artifacts.length - 3} more
            </button>
          ) : null}
        </div>

        {hiddenCount > 0 ? (
          <button
            type="button"
            className={s.expandBtn}
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded ? 'Less log' : `+${hiddenCount} earlier`}
          </button>
        ) : null}
      </footer>
    </article>
  );
}

export function Overview() {
  const navigate = useNavigate();
  const list = useWorkspaces();
  const [params] = useSearchParams();
  const [intent, setIntent] = useState('');
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const ai = useAiStatus();
  const selection = useAiSelection();
  const [answer, setAnswer] = useState<AskState>({ status: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  const live = runningNow();
  const pending = needsInput();
  const recentItems = recent();
  const jumpBack = recentItems.slice(0, 4);

  const lede = live
    ? `${live.name} has been running for ${live.activity}. ${pending.length}\u00A0${
        pending.length === 1 ? 'decision is' : 'decisions are'
      } waiting.`
    : pendingLede(pending.length);

  const text = intent.trim();
  const overLimit = text.length > AI_MAX_PROMPT;
  const unconfigured = ai !== null && !ai.configured;
  const sending = answer.status === 'sending';
  const canAsk = text.length > 0 && !overLimit && !sending && !unconfigured;

  const run = useCallback(
    async (prompt: string) => {
      setAnswer({ status: 'sending' });
      const controller = new AbortController();
      abortRef.current = controller;
      const result = await ask(prompt, controller.signal, selection);
      if (controller.signal.aborted) return;
      abortRef.current = null;
      setAnswer(
        result.ok
          ? { status: 'done', answer: result.answer }
          : { status: 'error', error: result.error },
      );
    },
    [selection],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAnswer({ status: 'idle' });
  }, []);

  const submit = () => {
    if (canAsk) void run(text);
  };

  const grow = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);

  useEffect(grow, [intent, grow]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (sending) return stop();
      if (intent.length > 0) return setIntent('');
      fieldRef.current?.blur();
    }
  };

  const reason = unconfigured
    ? 'Answers are off — this server has no model key.'
    : overLimit
      ? 'Too long for one question — trim it or split it.'
      : 'One question at a time. Nothing is started.';

  return (
    <PlainLayout size="console">
      <div className={s.canvas}>
        {/* ---- Band 1: Centered Claude-style Hero + Composer ---- */}
        <section className={s.hero} aria-label="Quick question">
          <p className={s.eyebrow}>{today()}</p>
          <h1 className={s.greeting}>Welcome back, {USER.name.split(' ')[0]}.</h1>
          <p className={s.lede}>{lede}</p>

          <div className={s.intentForm}>
            <div
              className={s.intentBox}
              data-over={overLimit || undefined}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  e.preventDefault();
                  fieldRef.current?.focus();
                }
              }}
            >
              <textarea
                ref={fieldRef}
                className={s.intentInput}
                placeholder="Ask one question…"
                value={intent}
                rows={1}
                onChange={(e) => setIntent(e.target.value)}
                onKeyDown={onKeyDown}
                readOnly={sending}
                aria-label="Ask one question"
                aria-describedby="intent-reason"
                aria-keyshortcuts="Enter"
                spellCheck={false}
              />

              <div className={s.intentBar}>
                <span className={s.intentMeta}>
                  {text.length > AI_MAX_PROMPT * 0.8 ? (
                    <span className={s.count} data-over={overLimit || undefined}>
                      {text.length}/{AI_MAX_PROMPT}
                    </span>
                  ) : null}
                  <kbd className={s.kbdInline}>↵</kbd> send
                  <span aria-hidden> · </span>
                  <kbd className={s.kbdInline}>⇧↵</kbd> new line
                </span>

                <span className={s.intentActions}>
                  <ModelSwitcher size="sm" align="right" placement="auto" />

                  {intent.length > 0 && !sending ? (
                    <button
                      type="button"
                      className={s.clearBtn}
                      onClick={() => {
                        setIntent('');
                        fieldRef.current?.focus();
                      }}
                      aria-label="Clear"
                      title="Clear (Esc)"
                    >
                      <IconClose size={13} />
                    </button>
                  ) : null}

                  {sending ? (
                    <Button
                      variant="quiet"
                      className={[s.sendBtn, s.stopBtn].join(' ')}
                      onClick={stop}
                      aria-label="Stop"
                      title="Stop"
                      icon={<IconStop size={13} />}
                    />
                  ) : (
                    <Button
                      variant="primary"
                      className={s.sendBtn}
                      onClick={submit}
                      disabled={!canAsk}
                      aria-describedby="intent-reason"
                      aria-label="Send"
                      title="Send (Enter)"
                      icon={<IconArrow size={15} />}
                    />
                  )}
                </span>
              </div>
            </div>

            <div className={s.intentFoot}>
              <p id="intent-reason" className={s.intentReason}>
                {reason}
              </p>
              <Link className={s.chatJump} to={routes.chat()}>
                Open full thread
                <IconChevron size={11} />
              </Link>
            </div>

            {answer.status !== 'idle' ? (
              <div className={s.answerInline} data-answer>
                <AiPanel state={answer} canRetry={canAsk} onStop={stop} onRetry={submit} />
              </div>
            ) : null}
          </div>
        </section>

        {/* ---- Band 2: Active Run ---- */}
        {live ? (
          <section className={s.section} aria-label="Active run">
            <div className={s.sectionHead}>
              <h2 className={s.sectionTitle}>Active run</h2>
              <span className={s.sectionAside}>1 running</span>
            </div>
            <LiveRunCard
              run={live}
              onOpen={() => navigate(routes.run(live.wsId, live.id))}
              onOpenArtifact={(to) => navigate(to)}
            />
          </section>
        ) : null}

        {/* ---- Band 3: Needs you (Decision cards) ---- */}
        <section className={s.section} aria-label="Needs you">
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Needs you</h2>
            <span className={s.sectionAside}>{pending.length} waiting</span>
          </div>
          {pending.length === 0 ? (
            <EmptyState
              title="Nothing needs you right now"
              hint="Runs that ask for a decision will appear here."
            />
          ) : (
            <ul className={s.decisionGrid}>
              {pending.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={s.decisionCard}
                    onClick={() => navigate(routes.run(item.wsId, item.id))}
                  >
                    <span className={s.decisionTop}>
                      <span className={s.decisionTag}>
                        <StatusDot tone="warn" />
                        {item.capabilities.includes('answer') ? 'Answer needed' : 'Review needed'}
                      </span>
                      <span className={s.decisionTime}>{item.started}</span>
                    </span>
                    <span className={s.decisionQuestion}>{question(item)}</span>
                    <span className={s.decisionFoot}>
                      <span className={s.decisionMeta}>
                        {item.name} · {getWorkspace(item.wsId)?.name}
                      </span>
                      <span className={s.decisionArrow} aria-hidden>
                        <IconChevron size={12} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---- Band 4: Workspaces ---- */}
        <section className={s.section} aria-label="Workspaces">
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Workspaces</h2>
            <span className={s.sectionAside}>{list.length}</span>
          </div>
          <WorkspaceGrid autoCreate={params.get('new') === '1'} />
        </section>

        {/* ---- Band 5: Unified Jump back in (eliminates Continue + Recently duplication) ---- */}
        <section className={s.section} aria-label="Jump back in">
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Jump back in</h2>
            <Link className={s.sectionLink} to={routes.recently()}>
              All recent ({recentItems.length})
              <IconChevron size={11} />
            </Link>
          </div>
          <ul className={s.rows}>
            {jumpBack.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button type="button" className={s.row} onClick={() => navigate(item.route)}>
                  <span className={s.rowGlyph}>{glyph(item)}</span>
                  <span className={s.rowMain}>
                    <span className={s.rowTitle}>{item.label}</span>
                    <span className={s.rowMeta}>
                      {KIND_LABEL[item.kind]} · {getWorkspace(item.wsId)?.name ?? 'Workspace'}
                    </span>
                  </span>
                  {item.state ? (
                    <span className={s.rowState}>
                      <StatusDot tone={STATE_TONE[item.state]} pulse={item.state === 'running'} />
                      {item.state === 'running' ? 'live' : STATE_LABEL[item.state]}
                    </span>
                  ) : null}
                  <span className={s.rowTime}>{item.when}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PlainLayout>
  );
}
