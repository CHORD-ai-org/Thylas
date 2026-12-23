/**
 * Browser-local file favorites (`thylas:file-favorites:v1`).
 * Used by the Library `Favorites` chip and FileDetailPage star toggle.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'thylas:file-favorites:v1';

type Envelope = { version: 1; ids: string[] };
const EMPTY: Envelope = { version: 1, ids: [] };

function read(): Envelope {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Envelope>;
    if (parsed.version !== 1 || !Array.isArray(parsed.ids)) return EMPTY;
    return {
      version: 1,
      ids: parsed.ids.filter((id): id is string => typeof id === 'string' && id.length > 0),
    };
  } catch {
    return EMPTY;
  }
}

let state: Envelope = read();
const listeners = new Set<() => void>();

function commit(next: Envelope): void {
  state = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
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

export function useFileFavorites(): string[] {
  return useSyncExternalStore(subscribe, () => state.ids, () => state.ids);
}

export function isFileFavorite(fileId: string): boolean {
  return state.ids.includes(fileId);
}

export function toggleFileFavorite(fileId: string): boolean {
  const exists = state.ids.includes(fileId);
  const ids = exists ? state.ids.filter((id) => id !== fileId) : [fileId, ...state.ids];
  commit({ version: 1, ids });
  return !exists;
}
