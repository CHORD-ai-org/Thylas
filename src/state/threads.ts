/**
 * Reactive local store for Workspace Threads (`/w/:wsId/t/:threadId`).
 *
 * Persisted in `localStorage` under `thylas:threads:v1`, seeded on first load
 * with representative Workspace threads (including「设计出后端架构」). All AI
 * turns drive the real `/api/ai/stream` endpoint from `ThreadStreamPane`.
 */
import { useSyncExternalStore } from 'react';
import { THREAD_SEEDS } from '../data/threadSeeds';
import {
  applyDecisionChoice,
  type ArchNode,
  type ThreadArtifact,
  type ThreadContextRef,
  type ThreadMessage,
  type ThreadRecord,
} from '../lib/threads';

const STORAGE_KEY = 'thylas:threads:v2';

type Envelope = {
  version: 1;
  threads: ThreadRecord[];
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readInitial(): ThreadRecord[] {
  if (typeof localStorage === 'undefined') return THREAD_SEEDS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return THREAD_SEEDS;
    const parsed = JSON.parse(raw) as Partial<Envelope>;
    if (parsed.version !== 1 || !Array.isArray(parsed.threads)) return THREAD_SEEDS;
    return parsed.threads.length > 0 ? parsed.threads : THREAD_SEEDS;
  } catch {
    return THREAD_SEEDS;
  }
}

let snapshot: ThreadRecord[] = readInitial();
const listeners = new Set<() => void>();

function persist(next: ThreadRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const env: Envelope = { version: 1, threads: next };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(env));
  } catch {
    /* ignore quota errors */
  }
}

function commit(next: ThreadRecord[]): void {
  snapshot = next;
  persist(next);
  for (const listener of listeners) listener();
}

function patchThread(
  threadId: string,
  updater: (thread: ThreadRecord) => ThreadRecord,
): ThreadRecord | null {
  let updated: ThreadRecord | null = null;
  const next = snapshot.map((t) => {
    if (t.id !== threadId) return t;
    updated = updater(t);
    return updated;
  });
  if (updated) commit(next);
  return updated;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): ThreadRecord[] => snapshot;

export function useThreads(): ThreadRecord[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function listThreadsForWorkspace(wsId: string): ThreadRecord[] {
  return snapshot.filter((t) => t.wsId === wsId).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getThreadById(threadId: string): ThreadRecord | undefined {
  return snapshot.find((t) => t.id === threadId);
}

export function createThread(input: { wsId: string; title?: string }): ThreadRecord {
  const now = Date.now();
  const created: ThreadRecord = {
    id: uid('t'),
    wsId: input.wsId,
    title: input.title?.trim() || '新建 Thread',
    status: 'active',
    coworkerIds: [],
    createdAt: now,
    updatedAt: now,
    messages: [],
    archNodes: [],
    artifacts: [],
    decisions: [],
    tasks: [],
    contextRefs: [],
  };
  commit([created, ...snapshot]);
  return created;
}

export function renameThread(threadId: string, title: string): void {
  const clean = title.trim();
  if (!clean) return;
  patchThread(threadId, (t) => ({ ...t, title: clean, updatedAt: Date.now() }));
}

export function archiveThread(threadId: string, archived = true): void {
  patchThread(threadId, (t) => ({
    ...t,
    status: archived ? 'archived' : t.decisions.some((d) => d.status === 'pending') ? 'needs_input' : 'active',
    updatedAt: Date.now(),
  }));
}

export function addUserMessage(
  threadId: string,
  text: string,
  quotedRef?: string,
): ThreadMessage | null {
  const msg: ThreadMessage = {
    id: uid('m'),
    role: 'user',
    author: 'Ceaser',
    text,
    at: Date.now(),
    ...(quotedRef ? { quotedRef } : {}),
  };
  const updated = patchThread(threadId, (t) => {
    const autoTitle =
      t.messages.length === 0 && (t.title === '新建 Thread' || t.title === 'New thread')
        ? text.replace(/\s+/g, ' ').trim().slice(0, 28)
        : t.title;
    return {
      ...t,
      title: autoTitle,
      status: t.status === 'archived' ? 'active' : 'running',
      updatedAt: msg.at,
      messages: [...t.messages, msg],
    };
  });
  return updated ? msg : null;
}

export function beginAssistantMessage(
  threadId: string,
  author = 'Thylas',
  coworkerId?: string,
): ThreadMessage | null {
  const msg: ThreadMessage = {
    id: uid('m'),
    role: 'assistant',
    author,
    ...(coworkerId ? { coworkerId } : {}),
    text: '',
    at: Date.now(),
    streaming: true,
  };
  const updated = patchThread(threadId, (t) => ({
    ...t,
    status: 'running',
    messages: [...t.messages, msg],
  }));
  return updated ? msg : null;
}

/** In-memory streaming delta update (persists only once finished). */
export function appendAssistantDelta(
  threadId: string,
  messageId: string,
  chunk: string,
): void {
  snapshot = snapshot.map((t) => {
    if (t.id !== threadId) return t;
    return {
      ...t,
      messages: t.messages.map((m) =>
        m.id === messageId ? { ...m, text: m.text + chunk } : m,
      ),
    };
  });
  for (const listener of listeners) listener();
}

export function finishAssistantMessage(
  threadId: string,
  messageId: string,
  meta: { model?: string; ms?: number; error?: string },
): void {
  patchThread(threadId, (t) => {
    const hasPending = t.decisions.some((d) => d.status === 'pending');
    return {
      ...t,
      status: t.status === 'archived' ? 'archived' : hasPending ? 'needs_input' : 'active',
      updatedAt: Date.now(),
      messages: t.messages.map((m) =>
        m.id === messageId
          ? {
              ...m,
              streaming: false,
              ...(meta.model ? { model: meta.model } : {}),
              ...(meta.ms !== undefined ? { ms: meta.ms } : {}),
              ...(meta.error ? { error: meta.error } : {}),
            }
          : m,
      ),
    };
  });
}

export function resolveThreadDecision(
  threadId: string,
  decisionId: string,
  optionId: string,
): void {
  patchThread(threadId, (t) => applyDecisionChoice(t, decisionId, optionId));
}

export function addArchNode(threadId: string, node: Omit<ArchNode, 'id'>): ArchNode | null {
  const created: ArchNode = { ...node, id: uid('node') };
  const ok = patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    archNodes: [...t.archNodes, created],
  }));
  return ok ? created : null;
}

export function removeArchNode(threadId: string, nodeId: string): void {
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    archNodes: t.archNodes.filter((n) => n.id !== nodeId),
  }));
}

export function addArtifact(
  threadId: string,
  artifact: Omit<ThreadArtifact, 'id' | 'version' | 'updatedAt'>,
): ThreadArtifact | null {
  const created: ThreadArtifact = {
    ...artifact,
    id: uid('art'),
    version: 1,
    updatedAt: Date.now(),
  };
  const ok = patchThread(threadId, (t) => ({
    ...t,
    updatedAt: created.updatedAt,
    artifacts: [created, ...t.artifacts],
    messages: artifact.sourceMessageId
      ? t.messages.map((m) =>
          m.id === artifact.sourceMessageId
            ? {
                ...m,
                artifactRefs: [
                  ...(m.artifactRefs ?? []),
                  { label: created.title, meta: '已收入工作台', tab: 'artifacts', artifactId: created.id },
                ],
              }
            : m,
        )
      : t.messages,
  }));
  return ok ? created : null;
}

export function acceptArtifactDiff(threadId: string, artifactId: string): void {
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    artifacts: t.artifacts.map((a) =>
      a.id === artifactId ? { ...a, diffAccepted: true, version: a.version + 1, updatedAt: Date.now() } : a,
    ),
  }));
}

export function toggleThreadTask(threadId: string, taskId: string): void {
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    tasks: t.tasks.map((task) => (task.id === taskId ? { ...task, done: !task.done } : task)),
  }));
}

export function addThreadTask(threadId: string, text: string, owner = '未指派'): void {
  const clean = text.trim();
  if (!clean) return;
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    tasks: [...t.tasks, { id: uid('tsk'), text: clean, done: false, owner }],
  }));
}

export function addContextRef(
  threadId: string,
  ref: Omit<ThreadContextRef, 'id'>,
): void {
  patchThread(threadId, (t) => {
    if (t.contextRefs.some((c) => c.label === ref.label)) return t;
    return {
      ...t,
      updatedAt: Date.now(),
      contextRefs: [...t.contextRefs, { ...ref, id: uid('ctx') }],
    };
  });
}

export function removeContextRef(threadId: string, refId: string): void {
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    contextRefs: t.contextRefs.filter((c) => c.id !== refId),
  }));
}

export function syncContextRef(threadId: string, refId: string): void {
  patchThread(threadId, (t) => ({
    ...t,
    updatedAt: Date.now(),
    contextRefs: t.contextRefs.map((c) =>
      c.id === refId ? { ...c, drifted: false, detail: c.detail.replace(/·.*更新/, '· 已同步最新') } : c,
    ),
  }));
}
