/**
 * Local SpaceOverview store (M1-4).
 * Persists versioned Purpose Space records + revision history in localStorage
 * under `thylas:space-overview:v1`. M2-3 will wire the same contract to the
 * authenticated local `space-overview.json` endpoint without changing UI callers.
 */
import { useSyncExternalStore } from 'react';
import {
  applySpaceUpdate,
  emptySpaceOverview,
  isSpaceOverview,
  restoreSpaceRevision,
  spaceScopeKey,
  type SpaceOverview,
  type SpacePatch,
  type SpaceProvenance,
  type SpaceRecord,
} from '../lib/space-overview';

export type { SpaceOverview, SpacePatch, SpaceProvenance, SpaceRecord, SpaceRevision } from '../lib/space-overview';
export { serializeSpaceOverview, spaceScopeKey } from '../lib/space-overview';

const KEY = 'thylas:space-overview:v1';

type Envelope = {
  version: 1;
  records: Record<string, SpaceRecord>;
};

const EMPTY: Envelope = { version: 1, records: {} };

function validRecord(value: unknown): value is SpaceRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<SpaceRecord>;
  return isSpaceOverview(r.current) && Array.isArray(r.revisions);
}

function read(): Envelope {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Envelope>;
    if (parsed.version !== 1 || typeof parsed.records !== 'object' || parsed.records === null) {
      return EMPTY;
    }
    const records: Record<string, SpaceRecord> = {};
    for (const [k, v] of Object.entries(parsed.records)) {
      if (validRecord(v)) records[k] = v;
    }
    return { version: 1, records };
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
      /* quota: keep in memory */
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

function recordFor(workspaceId: string, projectId: string | null = null): SpaceRecord {
  const key = spaceScopeKey(workspaceId, projectId);
  return state.records[key] ?? { current: emptySpaceOverview(workspaceId, projectId), revisions: [] };
}

function putRecord(workspaceId: string, projectId: string | null, next: SpaceRecord): void {
  const key = spaceScopeKey(workspaceId, projectId);
  commit({ ...state, records: { ...state.records, [key]: next } });
}

function nextWorkId(): string {
  return `sw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/* ---- reads ---- */

export function useSpaceOverview(workspaceId: string, projectId: string | null = null): SpaceRecord {
  useSyncExternalStore(subscribe, () => state, () => state);
  return recordFor(workspaceId, projectId);
}

export function getSpaceOverview(workspaceId: string, projectId: string | null = null): SpaceRecord {
  return recordFor(workspaceId, projectId);
}

/** Lookup by scope key string (used by snapshot resolution & drift detection). */
export function getSpaceByScopeKey(key: string): SpaceOverview | null {
  return state.records[key]?.current ?? null;
}

/* ---- writes (all deterministic L1 user actions, zero LLM calls) ---- */

export function updateSpaceFields(
  workspaceId: string,
  projectId: string | null,
  patch: SpacePatch,
  provenance?: SpaceProvenance,
): SpaceOverview {
  const next = applySpaceUpdate(recordFor(workspaceId, projectId), patch, provenance);
  putRecord(workspaceId, projectId, next);
  return next.current;
}

export function addSpaceWorkItem(
  workspaceId: string,
  projectId: string | null,
  text: string,
  provenance?: SpaceProvenance,
): SpaceOverview | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const rec = recordFor(workspaceId, projectId);
  const openWork = [
    ...rec.current.openWork,
    { id: nextWorkId(), text: trimmed, status: 'open' as const, ...(provenance ? { provenance } : {}) },
  ];
  const next = applySpaceUpdate(rec, { openWork }, provenance);
  putRecord(workspaceId, projectId, next);
  return next.current;
}

export function toggleSpaceWorkItem(
  workspaceId: string,
  projectId: string | null,
  itemId: string,
): SpaceOverview {
  const rec = recordFor(workspaceId, projectId);
  const openWork = rec.current.openWork.map((item) =>
    item.id === itemId
      ? { ...item, status: item.status === 'done' ? ('open' as const) : ('done' as const) }
      : item,
  );
  const next = applySpaceUpdate(rec, { openWork });
  putRecord(workspaceId, projectId, next);
  return next.current;
}

export function removeSpaceWorkItem(
  workspaceId: string,
  projectId: string | null,
  itemId: string,
): SpaceOverview {
  const rec = recordFor(workspaceId, projectId);
  const openWork = rec.current.openWork.filter((item) => item.id !== itemId);
  const next = applySpaceUpdate(rec, { openWork });
  putRecord(workspaceId, projectId, next);
  return next.current;
}

export function restoreSpaceVersion(
  workspaceId: string,
  projectId: string | null,
  targetVersion: number,
): SpaceOverview {
  const next = restoreSpaceRevision(recordFor(workspaceId, projectId), targetVersion);
  putRecord(workspaceId, projectId, next);
  return next.current;
}

export type L1Target = 'currentFocus' | 'openWork' | 'purpose' | 'nextFocus';

export function applyL1WriteBack(
  workspaceId: string,
  projectId: string | null,
  target: L1Target,
  text: string,
  provenance: SpaceProvenance,
): { overview: SpaceOverview; previousVersion: number } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const previousVersion = recordFor(workspaceId, projectId).current.version;
  const overview =
    target === 'openWork'
      ? addSpaceWorkItem(workspaceId, projectId, trimmed, provenance)
      : updateSpaceFields(workspaceId, projectId, { [target]: trimmed }, provenance);
  if (!overview) return null;
  return { overview, previousVersion };
}
