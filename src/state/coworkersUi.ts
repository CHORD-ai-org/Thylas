/**
 * Coworker Directory UI preferences (view mode & pinned top-3 roster slots).
 * Stored separately from `thylas:coworkers:v1` so directory presentation state
 * stays decoupled from the Coworker domain record envelope.
 */
import { useSyncExternalStore } from 'react';
import type { Coworker } from '../data/coworkers';

const KEY = 'thylas:coworkers:ui:v1';
export const MAX_PINNED_COWORKERS = 3;

export type CoworkerDirectoryMode = 'list' | 'grid';

export type CoworkerDirectoryUiState = {
  mode: CoworkerDirectoryMode;
  pinnedIds: string[];
  pinsCustomized: boolean;
};

const DEFAULT_STATE: CoworkerDirectoryUiState = {
  mode: 'list',
  pinnedIds: [],
  pinsCustomized: false,
};

function read(): CoworkerDirectoryUiState {
  if (typeof localStorage === 'undefined') return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_STATE;
    const p = parsed as Partial<CoworkerDirectoryUiState> & { version?: unknown };
    if (p.version !== 1) return DEFAULT_STATE;
    const mode: CoworkerDirectoryMode = p.mode === 'grid' ? 'grid' : 'list';
    const pinnedIds = Array.isArray(p.pinnedIds)
      ? Array.from(new Set(p.pinnedIds.filter((x): x is string => typeof x === 'string'))).slice(
          0,
          MAX_PINNED_COWORKERS,
        )
      : [];
    return {
      mode,
      pinnedIds,
      pinsCustomized: p.pinsCustomized === true,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

let snapshot: CoworkerDirectoryUiState = read();
const listeners = new Set<() => void>();

function commit(next: CoworkerDirectoryUiState): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, ...snapshot }));
    } catch {
      /* quota: keep working in memory */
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

const getSnapshot = (): CoworkerDirectoryUiState => snapshot;

export function useCoworkerDirectoryUi(): CoworkerDirectoryUiState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Resolve effective pinned Coworker IDs (at most 3):
 * - Once the user customizes pins, strictly honor their saved list (filtering deleted IDs).
 * - Before customization, pin active Coworkers up to 3, leaving non-active or overflow
 *   Coworkers cleanly in the vertical roster stream below.
 */
export function resolvePinnedIds(
  coworkers: readonly Coworker[],
  ui: CoworkerDirectoryUiState,
): string[] {
  const validIds = new Set(coworkers.map((c) => c.id));
  if (ui.pinsCustomized) {
    return ui.pinnedIds.filter((id) => validIds.has(id)).slice(0, MAX_PINNED_COWORKERS);
  }
  const active = coworkers.filter((c) => c.status === 'active').map((c) => c.id);
  if (active.length > 0) return active.slice(0, MAX_PINNED_COWORKERS);
  return coworkers.slice(0, Math.min(2, coworkers.length)).map((c) => c.id);
}

export function setDirectoryMode(mode: CoworkerDirectoryMode): void {
  if (snapshot.mode === mode) return;
  commit({ ...snapshot, mode });
}

export function togglePinCoworker(id: string, allCoworkers: readonly Coworker[]): boolean {
  const current = resolvePinnedIds(allCoworkers, snapshot);
  const exists = current.includes(id);
  const next = exists
    ? current.filter((x) => x !== id)
    : [id, ...current].slice(0, MAX_PINNED_COWORKERS);
  commit({ ...snapshot, pinnedIds: next, pinsCustomized: true });
  return !exists;
}

export function resetCoworkerDirectoryUi(): void {
  commit(DEFAULT_STATE);
}

/** Test seam. */
export function __readForTest(): CoworkerDirectoryUiState {
  return read();
}
