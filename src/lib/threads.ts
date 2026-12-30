/**
 * Pure domain types and helpers for Workspace Threads and the two-pane
 * Thread Workbench (`/w/:wsId/t/:threadId`).
 *
 * Strictly pure (`src/lib/`): no DOM, no React, no storage, no network.
 */
import type { Id } from './types';

export type ThreadStatus = 'active' | 'running' | 'needs_input' | 'archived';

export type ThreadLayoutMode = 'auto' | 'stream' | 'split' | 'canvas';

export type ThreadTabId = 'diagram' | 'artifacts' | 'decisions' | 'context';

export type ArchLayerId = 'edge' | 'service' | 'data';

export type ArchNode = {
  id: string;
  layer: ArchLayerId;
  name: string;
  tech: string;
  note: string;
  highlight?: 'none' | 'warn' | 'ok';
};

export type ThreadArtifactKind = 'sql' | 'code' | 'markdown' | 'api';

export type ThreadArtifactDiffLine = {
  kind: 'ctx' | 'add' | 'del';
  text: string;
};

export type ThreadArtifact = {
  id: string;
  title: string;
  kind: ThreadArtifactKind;
  lang: string;
  version: number;
  content: string;
  /** Optional proposed diff awaiting user accept/revert. */
  diff?: ThreadArtifactDiffLine[];
  diffAccepted?: boolean;
  updatedAt: number;
  sourceMessageId?: string;
};

export type ThreadDecisionOption = {
  id: string;
  label: string;
  summary: string;
  /** Optional linked architecture node mutation when chosen. */
  patchNode?: {
    nodeId: string;
    name: string;
    tech: string;
    note: string;
  };
};

export type ThreadDecision = {
  id: string;
  topic: string;
  question?: string;
  chosenLabel: string;
  chosenOptionId?: string;
  status: 'decided' | 'pending';
  options?: ThreadDecisionOption[];
  /** Optional task ID marked done automatically when this decision is resolved. */
  linkedTaskId?: string;
};

export type ThreadTask = {
  id: string;
  text: string;
  done: boolean;
  owner: string;
  isGate?: boolean;
};

export type ThreadContextRef = {
  id: string;
  kind: 'note' | 'file' | 'repo' | 'board' | 'compute';
  label: string;
  detail: string;
  drifted?: boolean;
  targetId?: string;
};

export type ThreadCotStep = {
  id: string;
  category: 'reasoning' | 'task' | 'gsc' | 'component' | 'coworker' | 'gate';
  action:
    | 'thinking'
    | 'component.read'
    | 'component.write'
    | 'gsc.query'
    | 'task.create'
    | 'gate.approval';
  title: string;
  status: 'done' | 'active' | 'running' | 'blocked';
  elapsedMs: number;
  summary?: string;
};

export type ThreadMessage = {
  id: string;
  role: 'user' | 'assistant';
  author: string;
  coworkerId?: string;
  text: string;
  at: number;
  model?: string;
  ms?: number;
  streaming?: boolean;
  error?: string;
  cotSummary?: string;
  cotSteps?: ThreadCotStep[];
  /** Reference pill quoted into the prompt (e.g. `架构图 · PostgreSQL 16`). */
  quotedRef?: string;
  /** Quick jumps to workbench tabs / artifacts mentioned in this turn. */
  artifactRefs?: { label: string; meta: string; tab: ThreadTabId; artifactId?: string }[];
  /** Optional inline decision prompt inside the stream. */
  decisionId?: string;
};

export type ThreadRecord = {
  id: Id;
  wsId: Id;
  title: string;
  status: ThreadStatus;
  summary?: string;
  /** Coworker IDs involved (resolved against `coworkersView()`). */
  coworkerIds: string[];
  updatedAt: number;
  createdAt: number;
  messages: ThreadMessage[];
  archNodes: ArchNode[];
  artifacts: ThreadArtifact[];
  decisions: ThreadDecision[];
  tasks: ThreadTask[];
  contextRefs: ThreadContextRef[];
  /** Active default workbench tab when opening split view. */
  defaultTab?: ThreadTabId;
  /** Pending label displayed quietly on Workspace Home when blocked. */
  pendingLabel?: string;
};

export type ThreadFilter = 'all' | 'active' | 'needs_input' | 'archived';

export type ExtractedCodeBlock = {
  lang: string;
  content: string;
  title: string;
  kind: ThreadArtifactKind;
};

export function hasDeliverables(thread: ThreadRecord): boolean {
  return (
    thread.archNodes.length > 0 ||
    thread.artifacts.length > 0 ||
    thread.decisions.length > 0 ||
    thread.tasks.length > 0
  );
}

export function effectiveLayoutMode(
  thread: ThreadRecord,
  preferred: ThreadLayoutMode,
): 'stream' | 'split' | 'canvas' {
  if (preferred === 'stream') return 'stream';
  if (preferred === 'canvas') return hasDeliverables(thread) ? 'canvas' : 'stream';
  if (preferred === 'split') return hasDeliverables(thread) ? 'split' : 'stream';
  return hasDeliverables(thread) ? 'split' : 'stream';
}

export function pendingDecisionCount(thread: ThreadRecord): number {
  return thread.decisions.filter((d) => d.status === 'pending').length;
}

export function threadSummaryLine(thread: ThreadRecord): string {
  if (thread.summary && thread.summary.trim() !== '') return thread.summary;
  const parts: string[] = [];
  if (thread.archNodes.length > 0) parts.push(`架构图 (${thread.archNodes.length} 节点)`);
  if (thread.artifacts.length > 0) {
    const first = thread.artifacts[0];
    parts.push(
      thread.artifacts.length === 1 && first
        ? first.title
        : `${thread.artifacts.length} 个产物`,
    );
  }
  if (thread.decisions.length > 0) parts.push(`${thread.decisions.length} 项选型`);
  if (thread.tasks.length > 0) {
    const done = thread.tasks.filter((t) => t.done).length;
    parts.push(`任务 ${done}/${thread.tasks.length}`);
  }
  if (parts.length === 0) {
    const msgCount = thread.messages.length;
    if (msgCount === 0) return '空白 Thread · 等待起手';
    return `${msgCount} 条对话`;
  }
  return parts.join(' · ');
}

export function pendingGateLabel(thread: ThreadRecord): string | null {
  if (thread.status === 'archived') return null;
  const pending = thread.decisions.find((d) => d.status === 'pending');
  if (pending) return `待拍板：${pending.topic}`;
  return thread.pendingLabel ?? null;
}

export function filterThreads(
  threads: readonly ThreadRecord[],
  filter: ThreadFilter,
  query = '',
): ThreadRecord[] {
  const q = query.trim().toLowerCase();
  return [...threads]
    .filter((t) => {
      if (filter === 'archived') return t.status === 'archived';
      if (t.status === 'archived') return false;
      if (filter === 'needs_input') return t.status === 'needs_input' || pendingDecisionCount(t) > 0;
      if (filter === 'active') return t.status === 'active' || t.status === 'running' || t.status === 'needs_input';
      return true;
    })
    .filter((t) => {
      if (!q) return true;
      const hay = [
        t.title,
        t.summary ?? '',
        threadSummaryLine(t),
        ...t.artifacts.map((a) => a.title),
        ...t.contextRefs.map((c) => c.label),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Pure helper: extract fenced code blocks from an assistant Markdown reply so
 * users can promote real AI-generated SQL / TypeScript / YAML directly into the
 * right-hand deliverable workbench in one click.
 */
export function extractCodeBlocks(markdown: string): ExtractedCodeBlock[] {
  const blocks: ExtractedCodeBlock[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = (match[1] ?? '').trim().toLowerCase() || 'txt';
    const content = (match[2] ?? '').trim();
    if (!content) continue;
    const isSql = lang === 'sql' || lang === 'postgres' || lang === 'postgresql';
    const isApi = lang === 'yaml' || lang === 'yml' || lang === 'openapi' || lang === 'json';
    const ext = isSql ? 'sql' : lang === 'typescript' || lang === 'ts' ? 'ts' : lang === 'python' || lang === 'py' ? 'py' : lang === 'markdown' || lang === 'md' ? 'md' : lang === 'yaml' || lang === 'yml' ? 'yaml' : lang === 'json' ? 'json' : 'txt';
    const kind: ThreadArtifactKind = isSql ? 'sql' : isApi ? 'api' : ext === 'md' ? 'markdown' : 'code';
    const title = isSql ? `schema-${idx}.${ext}` : isApi ? `spec-${idx}.${ext}` : `snippet-${idx}.${ext}`;
    blocks.push({ lang, content, title, kind });
    idx += 1;
  }
  return blocks;
}

/** Apply a decision option to a ThreadRecord immutably (diagram + table + task sync). */
export function applyDecisionChoice(
  thread: ThreadRecord,
  decisionId: string,
  optionId: string,
  now = Date.now(),
): ThreadRecord {
  const decision = thread.decisions.find((d) => d.id === decisionId);
  if (!decision) return thread;
  const option = decision.options?.find((o) => o.id === optionId);
  if (!option) return thread;

  const decisions: ThreadDecision[] = thread.decisions.map((d) =>
    d.id === decisionId
      ? {
          ...d,
          status: 'decided',
          chosenOptionId: option.id,
          chosenLabel: option.label,
        }
      : d,
  );

  const archNodes: ArchNode[] = option.patchNode
    ? thread.archNodes.map((n) =>
        n.id === option.patchNode?.nodeId
          ? {
              ...n,
              name: option.patchNode.name,
              tech: option.patchNode.tech,
              note: option.patchNode.note,
              highlight: 'ok',
            }
          : n,
      )
    : thread.archNodes;

  const tasks: ThreadTask[] = decision.linkedTaskId
    ? thread.tasks.map((t) =>
        t.id === decision.linkedTaskId ? { ...t, done: true, owner: '已拍板', isGate: false } : t,
      )
    : thread.tasks;

  const stillPending = decisions.some((d) => d.status === 'pending');

  return {
    ...thread,
    status: thread.status === 'archived' ? 'archived' : stillPending ? 'needs_input' : 'active',
    pendingLabel: stillPending ? thread.pendingLabel : undefined,
    updatedAt: now,
    decisions,
    archNodes,
    tasks,
  };
}

export function formatThreadAge(timestamp: number, now = Date.now()): string {
  const diff = Math.max(0, now - timestamp);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

export function buildArtifactMarkdown(artifact: ThreadArtifact): string {
  if (artifact.kind === 'markdown') return artifact.content;
  return `# ${artifact.title}\n\n\`\`\`${artifact.lang}\n${artifact.content}\n\`\`\`\n`;
}

export function availableWorkbenchTabs(thread: ThreadRecord): { id: ThreadTabId; label: string }[] {
  const tabs: { id: ThreadTabId; label: string }[] = [];
  if (thread.archNodes.length > 0) tabs.push({ id: 'diagram', label: '架构图' });
  if (thread.artifacts.length > 0) {
    const first = thread.artifacts[0];
    tabs.push({
      id: 'artifacts',
      label: thread.artifacts.length === 1 && first ? first.title : `产物 (${thread.artifacts.length})`,
    });
  }
  if (thread.decisions.length > 0 || thread.tasks.length > 0) {
    tabs.push({ id: 'decisions', label: '选型与任务' });
  }
  if (thread.contextRefs.length > 0 || hasDeliverables(thread)) {
    tabs.push({ id: 'context', label: `资料 (${thread.contextRefs.length})` });
  }
  return tabs;
}
