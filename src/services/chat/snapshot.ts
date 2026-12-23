/**
 * Client-side immutable ContextSnapshot builder & deterministic drift detector
 * (M1-3). Reads real store versions where available (`note.version`,
 * `file.updated`, `board.updated`) and marks unreadable items honestly with
 * `unreadReason`. Zero LLM calls.
 *
 * Note: full upstream payload assembly & byte-exact server verification arrive
 * in M2-2. This module gives M1-3 honest, inspectable snapshot records today.
 */
import { CONTEXT_MAX_CHARS, clampRange } from '../../lib/context-budget';
import type { ContextSnapshot, ContextSource, SnapshotEntry } from '../../lib/chat';
import { getBoard, getFile, getWorkspace } from '../../data/selectors';
import { listNotes } from '../../state/notes';
import { getSpaceByScopeKey, serializeSpaceOverview } from '../../state/spaceOverview';

export type DriftItem = {
  sourceId: string;
  name: string;
  capturedVersion: string;
  currentVersion: string;
};

export type DriftReport = {
  drifted: boolean;
  items: DriftItem[];
};

function snapshotId(): string {
  return `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function resolveEntry(source: ContextSource): SnapshotEntry {
  const realId = source.sourceId ?? source.id;

  if (source.kind === 'integration') {
    return {
      sourceId: realId,
      kind: source.kind,
      name: source.name,
      sourceVersion: 'ref',
      excerpt: '',
      truncated: false,
      unreadReason: 'Connected app is reference only — retrieval is not wired yet.',
    };
  }

  if (source.kind === 'workspace') {
    const ws = source.sourceId ? getWorkspace(source.sourceId) : undefined;
    const excerpt = ws ? `Workspace: ${ws.name}` : `Workspace: ${source.name}`;
    return {
      sourceId: realId,
      kind: source.kind,
      name: source.name,
      sourceVersion: 'ws',
      excerpt,
      truncated: false,
    };
  }

  if (source.kind === 'note') {
    const note = listNotes().find((n) => (source.sourceId ? n.id === source.sourceId : n.title === source.name));
    if (!note) {
      return {
        sourceId: realId,
        kind: source.kind,
        name: source.name,
        sourceVersion: 'missing',
        excerpt: '',
        truncated: false,
        unreadReason: 'Note is no longer available in this browser.',
      };
    }
    const full = `${note.title}\n\n${note.body}`;
    if (source.range) {
      const clamped = clampRange(source.range, full.length);
      const excerpt = full.slice(clamped.start, clamped.end);
      const truncated = excerpt.length < full.length;
      return {
        sourceId: note.id,
        kind: source.kind,
        name: note.title,
        sourceVersion: `v${note.version}`,
        excerpt,
        truncated,
        ...(truncated ? { truncationReason: `chars ${clamped.start}..${clamped.end} of ${full.length}` } : {}),
      };
    }
    return {
      sourceId: note.id,
      kind: source.kind,
      name: note.title,
      sourceVersion: `v${note.version}`,
      excerpt: full,
      truncated: false,
    };
  }

  if (source.kind === 'board') {
    const board = source.sourceId ? getBoard(source.sourceId) : undefined;
    if (!board) {
      return {
        sourceId: realId,
        kind: source.kind,
        name: source.name,
        sourceVersion: 'missing',
        excerpt: '',
        truncated: false,
        unreadReason: 'Board metadata is unavailable.',
      };
    }
    return {
      sourceId: board.id,
      kind: source.kind,
      name: board.name,
      sourceVersion: board.updated,
      excerpt: `Board "${board.name}" (${board.cards} cards, updated ${board.updated})`,
      truncated: false,
    };
  }

  if (source.kind === 'gsc') {
    return {
      sourceId: realId,
      kind: source.kind,
      name: source.name,
      sourceVersion: 'ref',
      excerpt: '',
      truncated: false,
      unreadReason: 'GSC runtime endpoint is not wired in this build.',
    };
  }

  if (source.kind === 'purpose') {
    const overview = getSpaceByScopeKey(realId);
    if (!overview || overview.version === 0) {
      return {
        sourceId: realId,
        kind: source.kind,
        name: source.name,
        sourceVersion: 'v0',
        excerpt: '',
        truncated: false,
        unreadReason: 'Purpose Space has no saved content yet.',
      };
    }
    const text = serializeSpaceOverview(overview);
    return {
      sourceId: realId,
      kind: source.kind,
      name: source.name,
      sourceVersion: `v${overview.version}`,
      excerpt: text,
      truncated: false,
    };
  }

  /* file */
  const file = source.sourceId ? getFile(source.sourceId) : undefined;
  return {
    sourceId: file?.id ?? realId,
    kind: source.kind,
    name: file?.name ?? source.name,
    sourceVersion: file?.updated ?? 'local',
    excerpt: '',
    truncated: false,
    unreadReason: 'File content reading wires up in M2-2 (metadata recorded here).',
  };
}

export function captureSnapshot(
  sources: readonly ContextSource[],
  limit = CONTEXT_MAX_CHARS,
): ContextSnapshot {
  const entries = sources.map(resolveEntry);
  const used = entries.reduce((sum, e) => sum + e.excerpt.length, 0);
  return {
    id: snapshotId(),
    capturedAt: Date.now(),
    budget: {
      unit: 'chars',
      limit,
      used,
      overBudget: used > limit,
    },
    entries,
  };
}

/** Deterministic version check — zero LLM calls. */
export function detectSnapshotDrift(snapshot: ContextSnapshot | undefined): DriftReport {
  if (!snapshot) return { drifted: false, items: [] };
  const notes = listNotes();
  const items: DriftItem[] = [];

  for (const entry of snapshot.entries) {
    if (entry.kind === 'note') {
      const note = notes.find((n) => n.id === entry.sourceId);
      if (!note) {
        if (entry.sourceVersion !== 'missing') {
          items.push({
            sourceId: entry.sourceId,
            name: entry.name,
            capturedVersion: entry.sourceVersion,
            currentVersion: 'deleted',
          });
        }
        continue;
      }
      const currentVersion = `v${note.version}`;
      if (currentVersion !== entry.sourceVersion) {
        items.push({
          sourceId: entry.sourceId,
          name: entry.name,
          capturedVersion: entry.sourceVersion,
          currentVersion,
        });
      }
    } else if (entry.kind === 'board') {
      const board = getBoard(entry.sourceId);
      if (board && board.updated !== entry.sourceVersion) {
        items.push({
          sourceId: entry.sourceId,
          name: entry.name,
          capturedVersion: entry.sourceVersion,
          currentVersion: board.updated,
        });
      }
    } else if (entry.kind === 'file') {
      const file = getFile(entry.sourceId);
      if (file && file.updated !== entry.sourceVersion) {
        items.push({
          sourceId: entry.sourceId,
          name: entry.name,
          capturedVersion: entry.sourceVersion,
          currentVersion: file.updated,
        });
      }
    } else if (entry.kind === 'purpose') {
      const overview = getSpaceByScopeKey(entry.sourceId);
      const currentVersion = overview ? `v${overview.version}` : 'v0';
      if (currentVersion !== entry.sourceVersion) {
        items.push({
          sourceId: entry.sourceId,
          name: entry.name,
          capturedVersion: entry.sourceVersion,
          currentVersion,
        });
      }
    }
  }

  return { drifted: items.length > 0, items };
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0 ms';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(Math.round(ms / 100) / 10).toFixed(1)}s`;
}
