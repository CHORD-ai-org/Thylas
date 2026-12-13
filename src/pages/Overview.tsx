import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import type { Process, RecentItem, RecentKind } from '../data/types';
import { USER } from '../data/mock';
import { AI_MAX_PROMPT, type AiErr } from '../lib/ai';
import { ask } from '../services/ai/client';
import type { Answer } from '../services/ai/types';
import { useAiSelection, useAiStatus } from '../state/ai';
import { useWorkspaces } from '../state/workspaces';
import { WorkspaceGrid } from './workspaces/WorkspaceGrid';
import {
  Button,
  Chip,
  EmptyState,
  NoteGlyph,
  ProcessGlyph,
  SectionLabel,
  StatusDot,
  TypeGlyph,
} from '../components/ui';
import { IconAnswer, IconArrow, IconBoards, IconClose, IconStop } from '../components/icons';
import { ArtifactCover, type CoverKind } from '../components/ArtifactCover';
import { PlainLayout } from '../shell/layouts';
import g from '../styles/grammar.module.css';
import s from './overview.module.css';

const KIND_LABEL: Record<RecentKind, string> = {
  file: 'File',
  note: 'Note',
  board: 'Whiteboard',
  process: 'Process',
};

/** One date line, stable for the day. Latin-only: the workspace speaks English. */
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

type AskState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'done'; answer: Answer }
  | { status: 'error'; error: AiErr };

/**
 * What the reader can do about each kind, kept apart from the server's
 * `message`: the server says what happened, this says what to do next. It is
 * the only place that knows a retry cannot help `unauthorized`.
 */
const NEXT_STEP: Record<AiErr['kind'], string> = {
  not_configured: 'Set the key, restart the dev server, then ask again.',
  unauthorized: 'Fix the key; this answer will not change until you do.',
  rate_limited: 'Wait for the window to pass, then ask again.',
  timeout: 'The model did not answer in time. Asking again is reasonable.',
  network: 'Check that the machine is online.',
  upstream: 'The model returned an error. Asking once more is reasonable.',
  contract: 'Nothing to retry — the reply did not match the agreed shape.',
};

/** Prose and fenced code, nothing else: no markdown engine, no HTML injection. */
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
  if (state.status === 'idle') {
    return (
      <div className={s.askIdle}>
        <p className={s.askLede}>Answers one question with the selected model. It does not start a process.</p>
      </div>
    );
  }

  if (state.status === 'sending') {
    return (
      <div className={s.askSending} aria-busy="true">
        <div className={s.askBars} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <p className={s.askNote}>Waiting for one answer…</p>
        <Button size="sm" onClick={onStop}>
          Stop
        </Button>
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

/** What a file id resolves to, for the output shelf's covers. A note is a note,
    a board is a board; anything else asks the file table. */
function coverKindOf(kind: 'file' | 'note' | 'board', id?: string): CoverKind {
  if (kind === 'board') return 'board';
  if (kind === 'note') return 'note';
  return getFile(id ?? '')?.kind ?? 'txt';
}

/**
 * The page's one object: a run, rendered as the console it actually is.
 *
 * clawsgo benchmark, second pass. The first pass made Overview a card full of
 * text — disciplined, and weightless. The reference puts the *product* on the
 * page at large scale; a workspace cannot show itself, so it shows the work:
 * a real timeline with times, tool calls and the artifacts the run produced.
 *
 * Every value here is the run's own (`Process.events`, `Process.artifacts`);
 * the row count is capped so the card keeps one height across runs.
 */
function LiveRun({ run, onOpen }: { run: Process; onOpen: () => void }) {
  const events = run.events.slice(-7);
  return (
    <aside className={s.stage} aria-label={`Live run ${run.name}`}>
      <div className={s.stack} aria-hidden="true">
        <i />
        <i />
      </div>
      <article className={s.console}>
        <header className={s.consoleHead}>
          <span className={s.consoleState}>
            <StatusDot tone="live" pulse />
            live
          </span>
          <span className={s.consoleName}>{run.name}</span>
          <span className={s.consoleType}>{run.type}</span>
          <span className={s.consoleElapsed}>{run.activity}</span>
        </header>

        <ol className={s.timeline}>
          {events.map((event) => (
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

        <footer className={s.consoleFoot}>
          <div className={s.footLabel}>
            <span>Output · {run.artifacts.length}</span>
            <button type="button" className={s.footOpen} onClick={onOpen}>
              Open run
            </button>
          </div>
          <div className={s.footCovers}>
            {run.artifacts.slice(0, 3).map((artifact) => (
              <span className={s.footCover} key={artifact.label}>
                <ArtifactCover kind={coverKindOf(artifact.kind, artifact.id)} size="sm" />
                <span className={s.footName}>{artifact.label}</span>
              </span>
            ))}
          </div>
        </footer>
      </article>
    </aside>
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
  const continuing = recent().slice(0, 3);
  /* The lede answers "what is happening" first: a live run, then the decisions
     waiting. It is the one sentence a person needs before anything else. */
  /* Non-breaking space before the count: a two-line lede that breaks between
     "2" and "decisions" is a typesetting defect, not a wrap. */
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
      /* An aborted request is not a failure: `stop()` already put the panel back
         to idle, and this late return must not overwrite that. */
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

  /* Auto-grow: one line until the sentence needs two, six lines at most. The
     field is a brief, not a search box — a single-line input that scrolls
     sideways hides the end of everything longer than sixty characters. */
  const grow = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 152)}px`;
  }, []);

  useEffect(grow, [intent, grow]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    /* Enter sends, Shift+Enter breaks the line — the convention every chat and
       agent product has used for a decade. While an IME is composing (Chinese,
       Japanese, Korean) Enter commits the candidate and must never send. */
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

  /* What the field will and will not do, in the field's own voice. Setup
     instructions belong in the docs, not under the primary input. */
  const reason = unconfigured
    ? 'Answers are off — this server has no model key.'
    : overLimit
      ? 'Too long for one question — trim it or split it.'
      : 'One question at a time. Nothing is started.';

  return (
    /* No side panel on this screen. An answer that arrives in a column beside
       the composer narrows the page, rewraps the greeting and slides the field
       out from under the cursor — the field must not move while it is being
       used. The answer lands directly under the question that produced it. */
    <PlainLayout size="console">
      <div className={[s.hero, live ? '' : s.heroSolo].join(' ').trim()}>
        <div className={s.copy}>
          <p className={s.eyebrow}>{today()}</p>
          <h1 className={s.greeting}>Welcome back, {USER.name.split(' ')[0]}.</h1>
          <p className={s.lede}>{lede}</p>

          <div className={s.intentForm}>
            <div
              className={s.intentBox}
              data-over={overLimit || undefined}
              /* A press anywhere in the field — its padding, its icons, the
                 text — puts the caret in the text, the way every input in every
                 other app behaves. */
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

              <span className={s.intentActions}>
                {intent.length > 0 && !sending ? (
                  <button
                    type="button"
                    className={s.clearBtn}
                    onClick={() => {
                      setIntent('');
                      fieldRef.current?.focus();
                    }}
                    aria-label="Clear"
                    title="Clear (esc)"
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

            <div className={s.intentFoot}>
              <p id="intent-reason" className={s.intentReason}>
                {reason}
              </p>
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
            </div>

            {answer.status !== 'idle' ? (
              <div className={s.answerInline} data-answer>
                <AiPanel state={answer} canRetry={canAsk} onStop={stop} onRetry={submit} />
              </div>
            ) : null}
          </div>
        </div>

        {live ? (
          <LiveRun run={live} onOpen={() => navigate(routes.run(live.wsId, live.id))} />
        ) : null}
      </div>

      <div className={s.split}>
        <section className={s.col}>
          <SectionLabel aside={String(continuing.length)}>Continue</SectionLabel>
          <ul className={s.rows}>
            {continuing.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button type="button" className={s.row} onClick={() => navigate(item.route)}>
                  <span className={s.rowGlyph}>{glyph(item)}</span>
                  <span className={s.rowMain}>
                    <span className={s.rowTitle}>{item.label}</span>
                    <span className={s.rowMeta}>
                      {KIND_LABEL[item.kind]} · {getWorkspace(item.wsId)?.name ?? 'Workspace'} ·{' '}
                      {item.when}
                    </span>
                  </span>
                  <span className={s.rowState}>
                    {item.state === 'running' ? (
                      <>
                        <StatusDot tone={STATE_TONE[item.state]} pulse />
                        live
                      </>
                    ) : item.state ? (
                      STATE_LABEL[item.state]
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className={s.col}>
          <SectionLabel aside={String(pending.length)}>Needs you</SectionLabel>
          {pending.length === 0 ? (
            <EmptyState
              title="Nothing needs you right now"
              hint="Runs that ask for a decision will appear here."
            />
          ) : (
            <>
              <ul className={s.rows}>
                {pending.map((run) => (
                  <li key={run.id}>
                    <button
                      type="button"
                      className={s.row}
                      onClick={() => navigate(routes.run(run.wsId, run.id))}
                    >
                      <span className={s.rowGlyph}>
                        <IconAnswer size={13} />
                      </span>
                      <span className={s.rowMain}>
                        <span className={[s.rowTitle, s.rowTitleWrap].join(' ')}>
                          {question(run)}
                        </span>
                        <span className={s.needMeta}>
                          <span className={s.rowMeta}>
                            {run.name} · {getWorkspace(run.wsId)?.name} · {run.started}
                          </span>
                          <Chip tone="warn">
                            {run.capabilities.includes('answer') ? 'answer' : 'review'}
                          </Chip>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className={s.block}>
        <SectionLabel aside={String(list.length)}>Workspaces</SectionLabel>
        <WorkspaceGrid autoCreate={params.get('new') === '1'} />
      </section>

      <section className={s.block}>
        <SectionLabel aside={String(recent().length)}>Recently</SectionLabel>
        <ul className={s.rows}>
          {recent()
            .slice(0, 4)
            .map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button
                  type="button"
                  className={[s.row, s.rowTight].join(' ')}
                  onClick={() => navigate(item.route)}
                >
                  <span className={s.rowGlyph}>{glyph(item)}</span>
                  <span className={s.rowTitle}>{item.label}</span>
                  <span className={s.rowInlineMeta}>
                    {KIND_LABEL[item.kind]} · {getWorkspace(item.wsId)?.name}
                  </span>
                  <span className={s.rowTime}>{item.when}</span>
                </button>
              </li>
            ))}
        </ul>
      </section>
    </PlainLayout>
  );
}
