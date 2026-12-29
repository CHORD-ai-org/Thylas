import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { routes } from '../lib/routes';
import {
  getFile,
  getWorkspace,
  needsInput,
  processesIn,
  recent,
  runningNow,
} from '../data/selectors';
import type { FileKind, Process } from '../data/types';
import { USER } from '../data/mock';
import { AI_MAX_PROMPT, type AiErr } from '../lib/ai';
import {
  CADENCE_LABEL,
  WHATS_NEXT_CADENCES,
  formatUpdatedAgo,
  synthesizeWhatsNext,
  type WhatsNextCadence,
} from '../lib/whats-next';
import { ask } from '../services/ai/client';
import type { Answer } from '../services/ai/types';
import { useAiSelection, useAiStatus } from '../state/ai';
import {
  addContextSource,
  addUserMessage,
  newConversation,
  openConversation,
  setDock,
  useChat,
} from '../state/chat';
import { coworkersView, useCoworkers } from '../state/coworkers';
import { allInboxItems, statusOfItem, unreadInboxCount, useInbox } from '../state/inbox';
import { pushToast } from '../state/toast';
import { displayNameOf, useUser } from '../state/user';
import {
  dismissWhatsNextItem,
  regenerateWhatsNext,
  setWhatsNextCadence,
  useWhatsNextState,
} from '../state/whatsNext';
import { useWorkspaces } from '../state/workspaces';
import { CoworkerAvatar } from '../components/CoworkerAvatar';
import { RecentGlyph, type RecentGlyphKind } from '../components/RecentGlyph';
import { Button, StatusDot } from '../components/ui';
import {
  IconArrow,
  IconChat,
  IconCheck,
  IconChevron,
  IconClose,
  IconCoworker,
  IconFolder,
  IconMore,
  IconPlus,
  IconStop,
  IconTerminal,
} from '../components/icons';
import { ModelSwitcher } from '../shell/ModelSwitcher';
import { PlainLayout } from '../shell/layouts';
import { WorkspaceGrid } from './workspaces/WorkspaceGrid';
import g from '../styles/grammar.module.css';
import s from './overview.module.css';

type ComposerMode = 'chat' | 'work' | 'coworker';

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

const MODE_PLACEHOLDER: Record<ComposerMode, string> = {
  chat: 'Ask one question or start a thread…',
  work: 'What would you like to build or work on?',
  coworker: 'Delegate a task to a Coworker…',
};

function questionOf(run: Process): string {
  const state = [...run.events].reverse().find((e) => e.kind === 'state');
  const text = (state ?? run.events[run.events.length - 1])?.text ?? '';
  return text.split(' · ')[1] ?? text ?? 'asked a question';
}

function inferFileKind(id: string, label: string): FileKind {
  const real = getFile(id)?.kind;
  if (real) return real;
  const ext = label.split('.').pop()?.toLowerCase();
  if (
    ext === 'pdf' ||
    ext === 'csv' ||
    ext === 'md' ||
    ext === 'parquet' ||
    ext === 'json' ||
    ext === 'png' ||
    ext === 'txt'
  ) {
    return ext;
  }
  return 'txt';
}

function EnvRingIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeDasharray="2.2 2.2"
      strokeLinecap="round"
      aria-hidden
    >
      <circle cx="8" cy="8" r="5.5" />
    </svg>
  );
}

function RefreshGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M13 8a5 5 0 1 1-1.35-3.42" />
      <path d="M13 3.2v2.9h-2.9" />
    </svg>
  );
}

function ClockGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="8" cy="8" r="5.6" />
      <path d="M8 5v3.2l2.1 1.3" />
    </svg>
  );
}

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
  onClose,
}: {
  state: AskState;
  canRetry: boolean;
  onStop: () => void;
  onRetry: () => void;
  onClose: () => void;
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
        <div className={s.askErrorActions}>
          {state.error.retryable && canRetry ? (
            <Button size="sm" onClick={onRetry}>
              Ask again
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={onClose}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={s.askAnswer}>
      <div className={s.answerBody} aria-live="polite">
        <AnswerText text={state.answer.text} />
      </div>
      <div className={s.answerFootRow}>
        <p className={s.answerFoot}>
          {state.answer.provider
            ? `${state.answer.provider}/${state.answer.model}`
            : state.answer.model}{' '}
          · dev endpoint · {state.answer.ms} ms
        </p>
        <button
          type="button"
          className={s.answerDismiss}
          onClick={onClose}
          aria-label="Dismiss answer"
        >
          <IconClose size={11} />
        </button>
      </div>
    </div>
  );
}

type ContinueCard = {
  key: string;
  tag: string;
  title: string;
  meta: string;
  tone: 'emerald' | 'amber' | 'violet' | 'sky';
  route: string;
  kind: RecentGlyphKind;
  fileKind?: FileKind;
  coworkerId?: string;
  status?: 'active' | 'paused';
};

type ActivityRow = {
  key: string;
  title: string;
  meta: string;
  when: string;
  route: string;
  kind: RecentGlyphKind;
  fileKind?: FileKind;
  state?: Process['state'];
  coworkerId?: string;
  fresh: boolean;
};

/**
 * Overview v2.0 — Calm Command Entry + Asymmetric Bento Desk.
 *
 * Layout:
 *   1. Left-aligned greeting + centered Mode Pills & unified Composer
 *   2. Left column: Continue Working (4 horizontal cards) + What's Next?
 *      (ambient gradient palette, borderless 2–3 visible scrollable items,
 *      scheduled generation footer)
 *   3. Right column: Full-height Linear polished frosted Recent Activity feed
 */
export function Overview() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const workspaces = useWorkspaces();
  const user = useUser();
  const chat = useChat();
  const inbox = useInbox();
  useCoworkers();
  const ai = useAiStatus();
  const selection = useAiSelection();
  const whatsNextState = useWhatsNextState();

  const [mode, setMode] = useState<ComposerMode>('work');
  const [selectedWsId, setSelectedWsId] = useState<string | null>(null);
  const [intent, setIntent] = useState('');
  const [answer, setAnswer] = useState<AskState>({ status: 'idle' });
  const [envOpen, setEnvOpen] = useState(false);
  const [envPos, setEnvPos] = useState<{ top: number; left: number } | null>(null);
  const [cadenceOpen, setCadenceOpen] = useState(false);
  const [cadencePos, setCadencePos] = useState<{ bottom: number; left: number } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [morePos, setMorePos] = useState<{ top: number; left: number } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const envBtnRef = useRef<HTMLButtonElement>(null);
  const envPopRef = useRef<HTMLDivElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const cadencePopRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const morePopRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const firstName = displayNameOf(user, USER.name).split(' ')[0] ?? 'there';
  const showWorkspaceModal = params.get('new') === '1';

  /* Gentle 30s tick so "Updated Xm ago" stays honest without noisy re-renders. */
  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  /* Close portal popovers on outside click / Escape. */
  useEffect(() => {
    if (!envOpen && !cadenceOpen && !moreOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        envPopRef.current?.contains(target) ||
        envBtnRef.current?.contains(target) ||
        cadencePopRef.current?.contains(target) ||
        cadenceBtnRef.current?.contains(target) ||
        morePopRef.current?.contains(target) ||
        moreBtnRef.current?.contains(target)
      ) {
        return;
      }
      setEnvOpen(false);
      setCadenceOpen(false);
      setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEnvOpen(false);
        setCadenceOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [envOpen, cadenceOpen, moreOpen]);

  const selectedWs = workspaces.find((w) => w.id === selectedWsId) ?? null;

  const text = intent.trim();
  const overLimit = text.length > AI_MAX_PROMPT;
  const unconfigured = ai !== null && !ai.configured;
  const sending = answer.status === 'sending';
  const canAsk = text.length > 0 && !overLimit && !sending && !unconfigured;

  const runQuickAsk = useCallback(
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
    if (!text || overLimit || sending) return;
    if (mode === 'coworker') {
      const cw = coworkersView()[0];
      const created = newConversation(cw ? { coworkerId: cw.id } : undefined);
      if (selectedWs) {
        addContextSource(created.id, {
          kind: 'workspace',
          sourceId: selectedWs.id,
          name: selectedWs.name,
        });
      }
      if (cw) {
        addContextSource(created.id, {
          kind: 'note',
          name: cw.name,
          detail: `coworker — ${cw.responsibilities.forWork.slice(0, 90)}`,
        });
      }
      addUserMessage(created.id, text);
      openConversation(created.id);
      setIntent('');
      navigate(routes.chatConversation(created.id));
      return;
    }
    if (canAsk) void runQuickAsk(text);
  };

  const grow = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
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

  /* ---- Live aggregated data for the 3 Overview v2 surfaces ---- */
  const live = runningNow();
  const pendingRuns = needsInput();
  const recentItems = recent();
  const coworkers = coworkersView();
  const activeThreads = chat.conversations.filter((c) => !c.archivedAt);
  const unreadCount = unreadInboxCount(inbox);

  /* 1. Continue Working: 4 polished horizontal cards (Thread · Coworker · File/Data · Note/Run) */
  const continueCards = useMemo<ContinueCard[]>(() => {
    const cards: ContinueCard[] = [];

    const topThread = activeThreads[0];
    cards.push(
      topThread
        ? {
            key: `cw-thread-${topThread.id}`,
            tag: 'Thread',
            title: topThread.title || 'Untitled thread',
            meta: `${topThread.messages.length} msg${topThread.messages.length === 1 ? '' : 's'}`,
            tone: 'emerald',
            route: routes.chatConversation(topThread.id),
            kind: 'thread',
          }
        : {
            key: 'cw-thread-new',
            tag: 'Thread',
            title: 'Start a fresh thread',
            meta: 'Chat workspace',
            tone: 'emerald',
            route: routes.chat(),
            kind: 'thread',
          },
    );

    const topCoworker = coworkers.find((c) => c.status === 'active') ?? coworkers[0];
    if (topCoworker) {
      cards.push({
        key: `cw-agent-${topCoworker.id}`,
        tag: 'Coworker',
        title: topCoworker.name,
        meta: `${topCoworker.memberships.length} workspace${topCoworker.memberships.length === 1 ? '' : 's'}`,
        tone: 'amber',
        route: routes.coworker(topCoworker.id),
        kind: 'coworker',
        coworkerId: topCoworker.id,
        status: topCoworker.status === 'active' ? 'active' : 'paused',
      });
    }

    const topFile = recentItems.find((r) => r.kind === 'file');
    if (topFile) {
      cards.push({
        key: `cw-file-${topFile.id}`,
        tag: getWorkspace(topFile.wsId)?.name ?? 'File',
        title: topFile.label,
        meta: topFile.when,
        tone: 'violet',
        route: topFile.route,
        kind: 'file',
        fileKind: inferFileKind(topFile.id, topFile.label),
      });
    }

    const fourthItem =
      recentItems.find((r) => r.kind === 'note' || r.kind === 'board') ??
      recentItems.find((r) => r.id !== topFile?.id);
    if (fourthItem) {
      cards.push({
        key: `cw-fourth-${fourthItem.kind}-${fourthItem.id}`,
        tag: fourthItem.kind === 'board' ? 'Board' : fourthItem.kind === 'note' ? 'Note' : 'Run',
        title: fourthItem.label,
        meta: fourthItem.when,
        tone: 'sky',
        route: fourthItem.route,
        kind: fourthItem.kind,
        fileKind:
          fourthItem.kind === 'file' ? inferFileKind(fourthItem.id, fourthItem.label) : undefined,
      });
    }

    return cards.slice(0, 4);
  }, [activeThreads, coworkers, recentItems]);

  /* 2. What's Next?: Ambient gradient queue (2–3 visible, smooth vertical scroll) */
  const whatsNextItems = useMemo(() => {
    const failedRuns = workspaces
      .flatMap((ws) => processesIn(ws.id))
      .filter((p) => p.state === 'failed')
      .map((p) => ({
        id: p.id,
        name: p.name,
        workspace: getWorkspace(p.wsId)?.name ?? 'Workspace',
        when: p.started,
        route: routes.run(p.wsId, p.id),
      }));

    const unreadInbox = allInboxItems(inbox)
      .filter((item) => statusOfItem(item, inbox) === 'unread')
      .map((item) => ({
        id: item.id,
        title: item.title,
        preview: item.preview,
        sender: item.sender.name,
        needsAttention: item.priority === 'attention',
        route: routes.inboxItem(item.id),
      }));

    return synthesizeWhatsNext(
      {
        needsInputRuns: pendingRuns.map((p) => ({
          id: p.id,
          name: p.name,
          workspace: getWorkspace(p.wsId)?.name ?? 'Workspace',
          question: questionOf(p),
          when: p.started,
          route: routes.run(p.wsId, p.id),
        })),
        failedRuns,
        liveRun: live
          ? {
              id: live.id,
              name: live.name,
              workspace: getWorkspace(live.wsId)?.name ?? 'Workspace',
              activity: live.activity,
              artifactCount: live.artifacts.length,
              route: routes.run(live.wsId, live.id),
            }
          : null,
        unreadInbox,
        recentObjects: recentItems.slice(0, 4).map((r) => ({
          id: r.id,
          label: r.label,
          kind: r.kind,
          workspace: getWorkspace(r.wsId)?.name ?? 'Workspace',
          when: r.when,
          route: r.route,
        })),
      },
      new Set(whatsNextState.dismissedIds),
    );
  }, [workspaces, inbox, pendingRuns, live, recentItems, whatsNextState.dismissedIds]);

  /* 3. Recent Activity: Linear polished frosted glass right column feed */
  const activityFeed = useMemo<ActivityRow[]>(() => {
    const rows: ActivityRow[] = [];
    const seen = new Set<string>();

    const push = (row: ActivityRow) => {
      if (seen.has(row.route)) return;
      seen.add(row.route);
      rows.push(row);
    };

    if (live) {
      push({
        key: `act-live-${live.id}`,
        title: live.name,
        meta: `Live run · ${getWorkspace(live.wsId)?.name ?? 'Workspace'}`,
        when: live.activity,
        route: routes.run(live.wsId, live.id),
        kind: 'process',
        state: 'running',
        fresh: true,
      });
    }

    for (const item of recentItems) {
      const wsName = getWorkspace(item.wsId)?.name ?? 'Workspace';
      const isFresh =
        item.when.includes('now') ||
        item.when.includes('m ago') ||
        item.when.includes('h ago') ||
        item.when.includes('yesterday');
      push({
        key: `act-rec-${item.kind}-${item.id}`,
        title: item.label,
        meta: `${wsName} · ${item.kind}`,
        when: item.when,
        route: item.route,
        kind: item.kind,
        fileKind: item.kind === 'file' ? inferFileKind(item.id, item.label) : undefined,
        state: item.state,
        fresh: isFresh,
      });
    }

    for (const cw of coworkers.slice(0, 2)) {
      push({
        key: `act-cw-${cw.id}`,
        title: cw.name,
        meta: `Coworker · ${cw.status}`,
        when: `${cw.memberships.length} ws`,
        route: routes.coworker(cw.id),
        kind: 'coworker',
        coworkerId: cw.id,
        fresh: false,
      });
    }

    return rows.slice(0, 10);
  }, [live, recentItems, coworkers]);

  const toggleEnvMenu = () => {
    setCadenceOpen(false);
    setMoreOpen(false);
    if (envOpen) {
      setEnvOpen(false);
      return;
    }
    const rect = envBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setEnvPos({
        top: Math.min(rect.bottom + 8, window.innerHeight - 240),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 236)),
      });
    }
    setEnvOpen(true);
  };

  const toggleCadenceMenu = () => {
    setEnvOpen(false);
    setMoreOpen(false);
    if (cadenceOpen) {
      setCadenceOpen(false);
      return;
    }
    const rect = cadenceBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setCadencePos({
        bottom: Math.max(12, window.innerHeight - rect.top + 8),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 208)),
      });
    }
    setCadenceOpen(true);
  };

  const toggleMoreMenu = () => {
    setEnvOpen(false);
    setCadenceOpen(false);
    if (moreOpen) {
      setMoreOpen(false);
      return;
    }
    const rect = moreBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setMorePos({
        top: Math.min(rect.bottom + 8, window.innerHeight - 190),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 216)),
      });
    }
    setMoreOpen(true);
  };

  const pickCadence = (next: WhatsNextCadence) => {
    setWhatsNextCadence(next);
    setCadenceOpen(false);
    pushToast({
      message:
        next === 'manual'
          ? "What's Next set to manual refresh"
          : `What's Next scheduled (${CADENCE_LABEL[next]})`,
      tone: 'plain',
    });
  };

  return (
    <PlainLayout size="console">
      <div className={s.canvas} data-overview-v2>
        {/* ---- 1. Left-aligned Greeting ---- */}
        <header className={s.topHead}>
          <h1 className={s.greeting}>Welcome back, {firstName}</h1>
          {unreadCount > 0 || live ? (
            <div className={s.topPulse}>
              {live ? (
                <button
                  type="button"
                  className={s.pulseChip}
                  onClick={() => navigate(routes.run(live.wsId, live.id))}
                >
                  <StatusDot tone="live" pulse />
                  <span>{live.name}</span>
                </button>
              ) : null}
              {unreadCount > 0 ? (
                <button
                  type="button"
                  className={s.pulseChip}
                  onClick={() => navigate(routes.inbox())}
                >
                  <span>Inbox</span>
                  <span className={s.pulseCount}>{unreadCount}</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </header>

        {/* ---- 2. Centered Mode Pills + Tactile Composer ---- */}
        <section className={s.composerStage} aria-label="Quick start">
          <div className={s.modeRow} role="tablist" aria-label="Composer mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'chat'}
              className={[s.modePill, mode === 'chat' ? s.modePillActive : ''].join(' ').trim()}
              onClick={() => setMode('chat')}
              data-overview-mode="chat"
            >
              <IconChat size={14} />
              <span>Chat</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'work'}
              className={[s.modePill, mode === 'work' ? s.modePillActive : ''].join(' ').trim()}
              onClick={() => setMode('work')}
              data-overview-mode="work"
            >
              <IconTerminal size={14} />
              <span>Work</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'coworker'}
              className={[s.modePill, mode === 'coworker' ? s.modePillActive : ''].join(' ').trim()}
              onClick={() => setMode('coworker')}
              data-overview-mode="coworker"
            >
              <IconCoworker size={14} />
              <span>Coworker</span>
            </button>
            <button
              ref={moreBtnRef}
              type="button"
              className={[s.modeMoreBtn, moreOpen ? s.modePillActive : ''].join(' ').trim()}
              aria-label="More actions"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={toggleMoreMenu}
              data-overview-mode-more
            >
              <IconMore size={14} />
            </button>
          </div>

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
              placeholder={MODE_PLACEHOLDER[mode]}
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
              <div className={s.intentLeft}>
                <button
                  ref={envBtnRef}
                  type="button"
                  className={[s.envBtn, envOpen || selectedWs ? s.envBtnOn : ''].join(' ').trim()}
                  aria-haspopup="menu"
                  aria-expanded={envOpen}
                  onClick={toggleEnvMenu}
                  data-overview-env
                >
                  {selectedWs ? <IconFolder size={13} /> : <EnvRingIcon size={14} />}
                  <span className={s.envLabel}>
                    {selectedWs ? selectedWs.name : 'No environment'}
                  </span>
                  <IconChevron size={10} dir="down" />
                </button>

                <ModelSwitcher size="sm" align="left" placement="auto" />
              </div>

              <div className={s.intentRight}>
                {text.length > AI_MAX_PROMPT * 0.8 ? (
                  <span className={s.count} data-over={overLimit || undefined}>
                    {text.length}/{AI_MAX_PROMPT}
                  </span>
                ) : null}

                <button
                  type="button"
                  className={s.iconAction}
                  aria-label="Attach context in full thread"
                  title="Open full thread with context attachments"
                  onClick={() => navigate(routes.chat())}
                >
                  <IconPlus size={14} />
                </button>

                {sending ? (
                  <button
                    type="button"
                    className={[s.sendCircle, s.sendCircleStop].join(' ')}
                    onClick={stop}
                    aria-label="Stop"
                    title="Stop"
                  >
                    <IconStop size={11} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={s.sendCircle}
                    onClick={submit}
                    disabled={mode === 'coworker' ? text.length === 0 : !canAsk}
                    aria-describedby="intent-reason"
                    aria-label="Send"
                    title="Send (Enter)"
                  >
                    <IconArrow size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className={s.intentFoot}>
            <p id="intent-reason" className={s.intentReason}>
              {reason}
            </p>
            <Link className={s.chatJump} to={routes.chat()}>
              Open full thread
              <IconChevron size={11} dir="right" />
            </Link>
          </div>

          {answer.status !== 'idle' ? (
            <div className={s.answerInline} data-answer>
              <AiPanel
                state={answer}
                canRetry={canAsk}
                onStop={stop}
                onRetry={submit}
                onClose={() => setAnswer({ status: 'idle' })}
              />
            </div>
          ) : null}
        </section>

        {/* Optional workspace creation surface when launched via ?new=1 */}
        {showWorkspaceModal ? (
          <section className={s.wsDrawer} aria-label="Create workspace">
            <div className={s.wsDrawerHead}>
              <h2 className={s.secTitle}>Workspaces</h2>
              <button
                type="button"
                className={s.wsDrawerClose}
                onClick={() => setParams({}, { replace: true })}
              >
                Done
              </button>
            </div>
            <WorkspaceGrid autoCreate />
          </section>
        ) : null}

        {/* ---- 3. Asymmetric Main Desk (Left: Continue + What's Next | Right: Recent Activity) ---- */}
        <section className={s.deskGrid} aria-label="Workspace overview">
          {/* LEFT COLUMN */}
          <div className={s.leftCol}>
            {/* 3A · Continue Working (4 horizontal cards) */}
            <div className={s.sectionBlock} data-continue-working>
              <div className={s.secHead}>
                <h2 className={s.secTitle}>Continue Working</h2>
              </div>

              <div className={s.continueGrid}>
                {continueCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    className={s.continueCard}
                    data-tone={card.tone}
                    data-continue-card={card.key}
                    onClick={() => navigate(card.route)}
                  >
                    <div className={s.continueTop}>
                      {card.kind === 'coworker' && card.coworkerId ? (
                        <span className={s.continueAvatar}>
                          <CoworkerAvatar id={card.coworkerId} size={36} />
                        </span>
                      ) : (
                        <span className={s.continueGlyph}>
                          <RecentGlyph
                            kind={card.kind}
                            fileKind={card.fileKind}
                            size={19}
                          />
                        </span>
                      )}
                      <span className={s.continueArrow} aria-hidden>
                        ↗
                      </span>
                    </div>

                    <div className={s.continueBody}>
                      <span className={s.continueTitle}>{card.title}</span>
                      <div className={s.continueFoot}>
                        <span className={s.continueTag}>{card.tag}</span>
                        <span className={s.continueMeta}>{card.meta}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3B · What's Next? (Ambient Gradient Palette, borderless 2–3 rows scrollable, scheduled) */}
            <div className={s.sectionBlock} data-whats-next>
              <div className={s.secHead}>
                <h2 className={s.secTitle}>What’s Next?</h2>
                <span className={s.secHint}>
                  {whatsNextItems.length > 3
                    ? `${whatsNextItems.length} queued · scroll`
                    : `${whatsNextItems.length} queued`}
                </span>
              </div>

              <div className={s.gradientPalette} data-whats-next-palette>
                {whatsNextItems.length === 0 ? (
                  <div className={s.nextEmpty}>
                    <p className={s.nextEmptyTitle}>All clear for now</p>
                    <p className={s.nextEmptySub}>
                      Everything awaiting your decision has been handled.
                    </p>
                    <button
                      type="button"
                      className={s.nextRestoreBtn}
                      onClick={() => {
                        regenerateWhatsNext();
                        pushToast({ message: "Refreshed What's Next", tone: 'plain' });
                      }}
                    >
                      Generate fresh queue
                    </button>
                  </div>
                ) : (
                  <div
                    className={s.nextScroll}
                    role="list"
                    aria-label="Suggested next actions"
                    data-whats-next-scroll
                  >
                    {whatsNextItems.map((item) => (
                      <div
                        key={item.id}
                        role="listitem"
                        className={s.nextRowWrap}
                        data-whats-next-item={item.id}
                      >
                        <button
                          type="button"
                          className={s.nextRow}
                          onClick={() => navigate(item.route)}
                        >
                          <span className={s.nextDot} data-kind={item.kind} aria-hidden />
                          <span className={s.nextCopy}>
                            <span className={s.nextTitle}>{item.title}</span>
                            <span className={s.nextDetail}>{item.detail}</span>
                          </span>
                          <span className={s.nextAction}>
                            {item.actionLabel}
                            <span aria-hidden> ↗</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className={s.nextDismiss}
                          aria-label={`Dismiss ${item.title}`}
                          title="Dismiss"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissWhatsNextItem(item.id);
                          }}
                        >
                          <IconClose size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Scheduled generation control strip beneath the gradient card */}
              <div className={s.scheduleBar} data-whats-next-schedule>
                <div className={s.scheduleLeft}>
                  <ClockGlyph size={12} />
                  <span>Scheduled generation</span>
                  <button
                    ref={cadenceBtnRef}
                    type="button"
                    className={s.cadenceBtn}
                    aria-haspopup="menu"
                    aria-expanded={cadenceOpen}
                    onClick={toggleCadenceMenu}
                    data-cadence-btn
                  >
                    <span>{CADENCE_LABEL[whatsNextState.cadence]}</span>
                    <IconChevron size={10} dir="down" />
                  </button>
                  <span className={s.scheduleSep} aria-hidden>
                    ·
                  </span>
                  <span className={s.scheduleAgo}>
                    Updated {formatUpdatedAgo(whatsNextState.lastGeneratedAt, nowTick)}
                  </span>
                </div>

                <button
                  type="button"
                  className={s.regenBtn}
                  onClick={() => {
                    regenerateWhatsNext();
                    setNowTick(Date.now());
                    pushToast({ message: "Updated What's Next suggestions", tone: 'plain' });
                  }}
                  data-whats-next-regen
                >
                  <RefreshGlyph size={11} />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN · Recent Activity (Linear Polished Frosted Glass) */}
          <aside className={s.rightCol} aria-label="Recent activity" data-recent-activity>
            <div className={s.secHead}>
              <h2 className={s.secTitle}>Recent Activity</h2>
            </div>

            <div className={s.frostedPanel} data-frosted-activity>
              <div className={s.activityList}>
                {activityFeed.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={[s.activityRow, !row.fresh ? s.activityRowDim : ''].join(' ').trim()}
                    onClick={() => navigate(row.route)}
                  >
                    <span className={s.activityGlyph}>
                      <RecentGlyph
                        kind={row.kind}
                        fileKind={row.fileKind}
                        state={row.state}
                        coworkerId={row.coworkerId}
                        size={17}
                        dimmed={!row.fresh}
                      />
                    </span>
                    <span className={s.activityCopy}>
                      <span className={s.activityTitle}>{row.title}</span>
                      <span className={s.activityMeta}>{row.meta}</span>
                    </span>
                    <span className={s.activityWhen}>{row.when}</span>
                  </button>
                ))}
              </div>

              <div className={s.frostedFoot}>
                <Link className={s.frostedLink} to={routes.recently()}>
                  <span>View all recent</span>
                  <IconChevron size={11} dir="right" />
                </Link>
              </div>
            </div>
          </aside>
        </section>
      </div>

      {/* Portal: Environment / Workspace selector */}
      {envOpen && envPos
        ? createPortal(
            <div
              ref={envPopRef}
              className={[s.menuPop, 'glass'].join(' ')}
              role="menu"
              aria-label="Choose workspace environment"
              style={{ top: envPos.top, left: envPos.left }}
            >
              <button
                type="button"
                role="menuitem"
                className={[s.menuRow, selectedWsId === null ? s.menuRowActive : '']
                  .join(' ')
                  .trim()}
                onClick={() => {
                  setSelectedWsId(null);
                  setEnvOpen(false);
                }}
              >
                <EnvRingIcon size={13} />
                <span className={s.menuLabel}>No environment</span>
                {selectedWsId === null ? <IconCheck size={12} /> : null}
              </button>
              <div className={s.menuDivider} />
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitem"
                  className={[s.menuRow, selectedWsId === ws.id ? s.menuRowActive : '']
                    .join(' ')
                    .trim()}
                  onClick={() => {
                    setSelectedWsId(ws.id);
                    setEnvOpen(false);
                  }}
                >
                  <IconFolder size={13} />
                  <span className={s.menuLabel}>{ws.name}</span>
                  {selectedWsId === ws.id ? <IconCheck size={12} /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}

      {/* Portal: What's Next scheduled cadence picker */}
      {cadenceOpen && cadencePos
        ? createPortal(
            <div
              ref={cadencePopRef}
              className={[s.menuPop, 'glass'].join(' ')}
              role="menu"
              aria-label="What's Next generation schedule"
              data-cadence-menu
              style={{ bottom: cadencePos.bottom, left: cadencePos.left, width: 196 }}
            >
              <div className={s.menuHead}>Auto-generate cadence</div>
              {WHATS_NEXT_CADENCES.map((c) => {
                const on = whatsNextState.cadence === c;
                return (
                  <button
                    key={c}
                    type="button"
                    role="menuitem"
                    className={[s.menuRow, on ? s.menuRowActive : ''].join(' ').trim()}
                    data-cadence-option={c}
                    onClick={() => pickCadence(c)}
                  >
                    <span className={s.menuLabel}>{CADENCE_LABEL[c]}</span>
                    {on ? <IconCheck size={12} /> : null}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}

      {/* Portal: Composer ··· More quick actions */}
      {moreOpen && morePos
        ? createPortal(
            <div
              ref={morePopRef}
              className={[s.menuPop, 'glass'].join(' ')}
              role="menu"
              aria-label="Quick actions"
              style={{ top: morePos.top, left: morePos.left, width: 204 }}
            >
              <button
                type="button"
                role="menuitem"
                className={s.menuRow}
                onClick={() => {
                  setMoreOpen(false);
                  setParams({ new: '1' });
                }}
              >
                <IconPlus size={13} />
                <span className={s.menuLabel}>New workspace</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={s.menuRow}
                onClick={() => {
                  setMoreOpen(false);
                  setDock(true);
                }}
              >
                <IconChat size={13} />
                <span className={s.menuLabel}>Open Chat Dock</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={s.menuRow}
                onClick={() => {
                  setMoreOpen(false);
                  navigate(routes.inbox());
                }}
              >
                <span className={s.menuLabel}>Open Inbox</span>
                {unreadCount > 0 ? <span className={s.menuMeta}>{unreadCount}</span> : null}
              </button>
            </div>,
            document.body,
          )
        : null}
    </PlainLayout>
  );
}
