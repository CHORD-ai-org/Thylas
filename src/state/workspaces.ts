/**
 * Workspaces store: create, rename/configure (description + accent mark), and
 * delete (with cascading workspace notes & tombstone for seeds).
 *
 * Counts are always derived from domain stores — never duplicated as stale state.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { BOARDS, FILES, PROCESSES, WORKSPACES } from '../data/mock';
import type { Workspace, WorkspaceAccent } from '../data/types';
import { listNotes, removeNote } from './notes';

export const MAX_WORKSPACE_NAME = 40;
export const MAX_WORKSPACE_DESCRIPTION = 160;

export const WORKSPACE_ACCENTS: readonly WorkspaceAccent[] = [
  'blue',
  'green',
  'clay',
  'violet',
  'teal',
  'amber',
] as const;

const KEY = 'thylas:workspaces:v1';

type Created = {
  id: string;
  name: string;
  description?: string;
  accent?: WorkspaceAccent;
  createdAt: number;
};

type WorkspaceOverride = {
  name?: string;
  description?: string;
  accent?: WorkspaceAccent;
};

type State = {
  created: Created[];
  deleted: string[];
  overrides: Record<string, WorkspaceOverride>;
};

const EMPTY: State = { created: [], deleted: [], overrides: {} };

const SEED_DEFAULTS: Record<string, { description: string; accent: WorkspaceAccent }> = {
  'ws-research': {
    description: 'Protocols, benchmarks, and literature experiments.',
    accent: 'blue',
  },
  'ws-onda': {
    description: 'Shared lab reviews, boundary probes, and collaborative runs.',
    accent: 'clay',
  },
};

function isAccent(value: unknown): value is WorkspaceAccent {
  return typeof value === 'string' && WORKSPACE_ACCENTS.includes(value as WorkspaceAccent);
}

export function workspaceAccentOf(ws: Pick<Workspace, 'id' | 'accent'>): WorkspaceAccent {
  if (ws.accent && isAccent(ws.accent)) return ws.accent;
  if (SEED_DEFAULTS[ws.id]) return SEED_DEFAULTS[ws.id]!.accent;
  let hash = 0;
  for (let i = 0; i < ws.id.length; i += 1) {
    hash = (hash * 31 + ws.id.charCodeAt(i)) >>> 0;
  }
  return WORKSPACE_ACCENTS[hash % WORKSPACE_ACCENTS.length]!;
}

function isCreated(value: unknown): value is Created {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<Created>;
  return (
    typeof v.id === 'string' &&
    v.id.startsWith('ws-') &&
    typeof v.name === 'string' &&
    v.name.trim().length > 0 &&
    v.name.length <= MAX_WORKSPACE_NAME &&
    typeof v.createdAt === 'number'
  );
}

function readOverrides(raw: unknown): Record<string, WorkspaceOverride> {
  if (typeof raw !== 'object' || raw === null) return {};
  const result: Record<string, WorkspaceOverride> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Partial<WorkspaceOverride>;
    const clean: WorkspaceOverride = {};
    if (typeof e.name === 'string' && e.name.trim().length > 0 && e.name.length <= MAX_WORKSPACE_NAME) {
      clean.name = e.name.trim();
    }
    if (typeof e.description === 'string' && e.description.length <= MAX_WORKSPACE_DESCRIPTION) {
      clean.description = e.description.trim();
    }
    if (isAccent(e.accent)) {
      clean.accent = e.accent;
    }
    if (Object.keys(clean).length > 0) result[id] = clean;
  }
  return result;
}

function read(): State {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return EMPTY;
    const candidate = parsed as {
      version?: unknown;
      created?: unknown;
      deleted?: unknown;
      overrides?: unknown;
    };
    if (candidate.version !== 1) return EMPTY;
    return {
      created: Array.isArray(candidate.created)
        ? candidate.created.filter(isCreated).map((c) => ({
            id: c.id,
            name: c.name,
            createdAt: c.createdAt,
            ...(typeof c.description === 'string' && c.description.length <= MAX_WORKSPACE_DESCRIPTION
              ? { description: c.description.trim() }
              : {}),
            ...(isAccent(c.accent) ? { accent: c.accent } : {}),
          }))
        : [],
      deleted: Array.isArray(candidate.deleted)
        ? candidate.deleted.filter((id): id is string => typeof id === 'string')
        : [],
      overrides: readOverrides(candidate.overrides),
    };
  } catch {
    return EMPTY;
  }
}

let snapshot: State = read();
const listeners = new Set<() => void>();

function commit(next: State): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, ...snapshot }));
    } catch {
      /* quota or locked profile: session keeps state in memory */
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): State => snapshot;

let idCache: { state: State; ids: Set<string> } | null = null;

/** The workspaces that still exist. Selectors ask this, not the sample data. */
export function liveIds(): Set<string> {
  if (idCache?.state === snapshot) return idCache.ids;
  const ids = new Set(WORKSPACES.map((w) => w.id));
  for (const id of snapshot.deleted) ids.delete(id);
  for (const made of snapshot.created) ids.add(made.id);
  idCache = { state: snapshot, ids };
  return ids;
}

export function workspaceExists(id: string | undefined): boolean {
  return id !== undefined && liveIds().has(id);
}

function countsFor(wsId: string): Workspace['counts'] {
  return {
    files: FILES.filter((f) => f.wsId === wsId).length,
    boards: BOARDS.filter((b) => b.wsId === wsId).length,
    processes: PROCESSES.filter((p) => p.wsId === wsId).length,
    notes: listNotes().filter((n) => n.scope === 'workspace' && n.wsId === wsId).length,
  };
}

/** Seeds first, then user-created workspaces (newest first), with overrides applied. */
export function listWorkspaces(): Workspace[] {
  const live = liveIds();
  const seeds: Workspace[] = WORKSPACES.filter((w) => live.has(w.id)).map((w) => {
    const ov = snapshot.overrides[w.id];
    const defaults = SEED_DEFAULTS[w.id];
    return {
      ...w,
      name: ov?.name ?? w.name,
      description: ov?.description ?? defaults?.description ?? '',
      accent: ov?.accent ?? defaults?.accent ?? workspaceAccentOf(w),
      counts: countsFor(w.id),
    };
  });
  const made: Workspace[] = [...snapshot.created]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((c) => {
      const ov = snapshot.overrides[c.id];
      return {
        id: c.id,
        name: ov?.name ?? c.name,
        scope: 'personal',
        description: ov?.description ?? c.description ?? '',
        accent: ov?.accent ?? c.accent ?? workspaceAccentOf({ id: c.id }),
        counts: countsFor(c.id),
      };
    });
  return [...seeds, ...made];
}

export type CreateResult =
  | { ok: true; workspace: Workspace }
  | { ok: false; reason: 'empty' | 'too-long' | 'duplicate'; message: string };

export function createWorkspace(
  rawName: string,
  opts?: { description?: string; accent?: WorkspaceAccent },
): CreateResult {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name) {
    return { ok: false, reason: 'empty', message: 'A workspace needs a name.' };
  }
  if (name.length > MAX_WORKSPACE_NAME) {
    return {
      ok: false,
      reason: 'too-long',
      message: `A name is capped at ${MAX_WORKSPACE_NAME} characters; this one is ${name.length}.`,
    };
  }
  const taken = listWorkspaces().some((w) => w.name.toLowerCase() === name.toLowerCase());
  if (taken) {
    return {
      ok: false,
      reason: 'duplicate',
      message: `“${name}” already exists. Two workspaces with the same name cannot be told apart.`,
    };
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'workspace';
  const live = liveIds();
  let id = `ws-${slug}-${Date.now().toString(36)}`;
  for (let n = 2; live.has(id); n++) id = `ws-${slug}-${Date.now().toString(36)}-${n}`;

  const description = opts?.description?.trim().slice(0, MAX_WORKSPACE_DESCRIPTION);
  const accent = opts?.accent && isAccent(opts.accent) ? opts.accent : undefined;

  commit({
    ...snapshot,
    created: [
      ...snapshot.created,
      {
        id,
        name,
        ...(description ? { description } : {}),
        ...(accent ? { accent } : {}),
        createdAt: Date.now(),
      },
    ],
  });

  const workspace = listWorkspaces().find((w) => w.id === id);
  if (!workspace) {
    return { ok: false, reason: 'duplicate', message: `“${name}” could not be created.` };
  }
  return { ok: true, workspace };
}

export type UpdateWorkspaceResult =
  | { ok: true; workspace: Workspace }
  | { ok: false; reason: 'not-found' | 'empty' | 'too-long' | 'duplicate'; message: string };

export function updateWorkspace(
  id: string,
  patch: { name?: string; description?: string; accent?: WorkspaceAccent },
): UpdateWorkspaceResult {
  const existing = listWorkspaces().find((w) => w.id === id);
  if (!existing) {
    return { ok: false, reason: 'not-found', message: 'Workspace not found.' };
  }

  const nextOverride: WorkspaceOverride = { ...(snapshot.overrides[id] ?? {}) };

  if (patch.name !== undefined) {
    const cleanName = patch.name.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      return { ok: false, reason: 'empty', message: 'A workspace needs a name.' };
    }
    if (cleanName.length > MAX_WORKSPACE_NAME) {
      return {
        ok: false,
        reason: 'too-long',
        message: `A name is capped at ${MAX_WORKSPACE_NAME} characters; this one is ${cleanName.length}.`,
      };
    }
    const duplicate = listWorkspaces().some(
      (w) => w.id !== id && w.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      return {
        ok: false,
        reason: 'duplicate',
        message: `“${cleanName}” already exists.`,
      };
    }
    nextOverride.name = cleanName;
  }

  if (patch.description !== undefined) {
    nextOverride.description = patch.description.trim().slice(0, MAX_WORKSPACE_DESCRIPTION);
  }

  if (patch.accent !== undefined && isAccent(patch.accent)) {
    nextOverride.accent = patch.accent;
  }

  commit({
    ...snapshot,
    overrides: {
      ...snapshot.overrides,
      [id]: nextOverride,
    },
  });

  const updated = listWorkspaces().find((w) => w.id === id);
  if (!updated) {
    return { ok: false, reason: 'not-found', message: 'Workspace not found.' };
  }
  return { ok: true, workspace: updated };
}

export type DeleteSummary = { name: string; files: number; boards: number; processes: number; notes: number };

export function deleteWorkspace(id: string): DeleteSummary | null {
  const target = listWorkspaces().find((w) => w.id === id);
  if (!target) return null;

  const doomed = listNotes().filter((n) => n.scope === 'workspace' && n.wsId === id);
  for (const note of doomed) removeNote(note.id);

  const isSeed = WORKSPACES.some((w) => w.id === id);
  const nextOverrides = { ...snapshot.overrides };
  delete nextOverrides[id];

  commit({
    created: snapshot.created.filter((c) => c.id !== id),
    deleted: isSeed ? [...snapshot.deleted, id] : snapshot.deleted,
    overrides: nextOverrides,
  });

  return { name: target.name, ...target.counts };
}

export function resetWorkspaces(): void {
  commit(EMPTY);
}

export function useWorkspaces(): Workspace[] {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => listWorkspaces(), [state]);
}
