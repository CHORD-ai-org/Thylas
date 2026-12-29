/**
 * Persistent schedule & refresh state for Overview's "What's Next?" strip
 * (`thylas:whats-next:v1`).
 */
import { useEffect, useSyncExternalStore } from 'react';
import {
  isScheduleDue,
  isWhatsNextCadence,
  type WhatsNextCadence,
} from '../lib/whats-next';

const STORAGE_KEY = 'thylas:whats-next:v1';

export type WhatsNextPrefs = {
  cadence: WhatsNextCadence;
  lastGeneratedAt: number;
  dismissedIds: string[];
  generationCount: number;
};

function loadState(): WhatsNextPrefs {
  const now = Date.now();
  const fallback: WhatsNextPrefs = {
    cadence: '4h',
    lastGeneratedAt: now,
    dismissedIds: [],
    generationCount: 1,
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return fallback;
    const p = parsed as Partial<WhatsNextPrefs>;
    return {
      cadence: isWhatsNextCadence(p.cadence) ? p.cadence : '4h',
      lastGeneratedAt:
        typeof p.lastGeneratedAt === 'number' && Number.isFinite(p.lastGeneratedAt)
          ? p.lastGeneratedAt
          : now,
      dismissedIds: Array.isArray(p.dismissedIds)
        ? p.dismissedIds.filter((x): x is string => typeof x === 'string')
        : [],
      generationCount:
        typeof p.generationCount === 'number' && Number.isFinite(p.generationCount)
          ? p.generationCount
          : 1,
    };
  } catch {
    return fallback;
  }
}

let state: WhatsNextPrefs = loadState();
const listeners = new Set<() => void>();

function persist(next: WhatsNextPrefs): void {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota or private mode */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): WhatsNextPrefs => state;

export function setWhatsNextCadence(cadence: WhatsNextCadence): void {
  persist({ ...state, cadence });
}

/** Triggers a fresh generation pass and restores dismissed suggestions. */
export function regenerateWhatsNext(): void {
  persist({
    ...state,
    lastGeneratedAt: Date.now(),
    dismissedIds: [],
    generationCount: state.generationCount + 1,
  });
}

export function dismissWhatsNextItem(id: string): void {
  if (state.dismissedIds.includes(id)) return;
  persist({
    ...state,
    dismissedIds: [...state.dismissedIds, id],
  });
}

export function useWhatsNextState(): WhatsNextPrefs {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (isScheduleDue(state.lastGeneratedAt, state.cadence)) {
      regenerateWhatsNext();
    }
    if (state.cadence === 'manual') return undefined;
    const timer = window.setInterval(() => {
      if (isScheduleDue(state.lastGeneratedAt, state.cadence)) {
        regenerateWhatsNext();
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [snap.cadence]);

  return snap;
}
