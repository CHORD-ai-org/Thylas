/**
 * The AI endpoint status, the model this person picked, and local pinned models.
 *
 * Since D-061 the server serves several providers, so "which model is this" is
 * a real answer with more than one possible value. All surfaces — Composer,
 * ChatDock, Overview, Coworker quick-engage, CommandPalette, and Settings —
 * subscribe here so they never disagree.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { selectionInCatalog, type AiSelection, type AiStatusBody } from '../lib/ai';
import { isModelEffort, modelSelectionKey, type ModelEffort } from '../lib/models';
import { probe } from '../services/ai/client';
import { prefsOf, setPref, useUser } from './user';

const PINS_KEY = 'thylas:model-pins:v1';
const EFFORT_KEY = 'thylas:model-effort:v1';

let status: AiStatusBody | null = null;
let probed = false;
let probing = false;
let inflight: Promise<AiStatusBody | null> | null = null;
const listeners = new Set<() => void>();

function loadPinned(): string[] {
  try {
    const raw = localStorage.getItem(PINS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.includes('/'));
  } catch {
    return [];
  }
}

let pinned: readonly string[] = loadPinned();
const pinListeners = new Set<() => void>();

function loadEffort(): ModelEffort {
  try {
    const raw = localStorage.getItem(EFFORT_KEY);
    return isModelEffort(raw) ? raw : 'high';
  } catch {
    return 'high';
  }
}

let effort: ModelEffort = loadEffort();
const effortListeners = new Set<() => void>();

function emitEffort(): void {
  for (const listener of effortListeners) listener();
}

function subscribeEffort(listener: () => void): () => void {
  effortListeners.add(listener);
  return () => {
    effortListeners.delete(listener);
  };
}

const getEffortSnapshot = (): ModelEffort => effort;

function emitStatus(): void {
  for (const listener of listeners) listener();
}

function emitPins(): void {
  for (const listener of pinListeners) listener();
}

function subscribeStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribePins(listener: () => void): () => void {
  pinListeners.add(listener);
  return () => {
    pinListeners.delete(listener);
  };
}

const getStatusSnapshot = (): AiStatusBody | null => status;
const getProbingSnapshot = (): boolean => probing;
const getPinsSnapshot = (): readonly string[] => pinned;

/** Immediately apply an updated AI status returned by `/api/ai/config`. */
export function applyAiStatus(next: AiStatusBody): void {
  probed = true;
  status = next;
  emitStatus();
}

/** Re-probe `/api/ai/status` on demand (e.g. after updating `.env.local`). */
export function refreshAiStatus(): Promise<AiStatusBody | null> {
  if (inflight) return inflight;
  probed = true;
  probing = true;
  emitStatus();
  inflight = probe()
    .then((body) => {
      status = body;
      return body;
    })
    .finally(() => {
      probing = false;
      inflight = null;
      emitStatus();
    });
  return inflight;
}

/** One automatic probe per session. A failed probe leaves the controls enabled. */
export function ensureAiStatus(): void {
  if (probed) return;
  void refreshAiStatus();
}

/** The status of the model endpoint, or null when it could not be reached. */
export function useAiStatus(): AiStatusBody | null {
  useEffect(() => {
    ensureAiStatus();
  }, []);
  return useSyncExternalStore(subscribeStatus, getStatusSnapshot, getStatusSnapshot);
}

/** Whether `/api/ai/status` is currently being probed. */
export function useAiProbing(): boolean {
  return useSyncExternalStore(subscribeStatus, getProbingSnapshot, getProbingSnapshot);
}

/**
 * The model this person picked — if the server still serves it. A stored
 * choice whose provider was removed or whose model left the allowlist never
 * reaches the wire: the server's default takes over instead.
 */
export function useAiSelection(): AiSelection | null {
  const currentStatus = useAiStatus();
  const user = useUser();
  const stored = prefsOf(user).model;
  if (selectionInCatalog(stored, currentStatus?.providers)) return stored;
  const fallback = currentStatus?.default;
  if (fallback) return { provider: fallback.provider, model: fallback.model };
  return null;
}

/** Remember a choice. The server checks it against its own catalog again. */
export function chooseAiModel(selection: AiSelection): void {
  setPref('model', selection);
}

/** Pinned (`provider/model`) favorites persisted locally for fast access. */
export function usePinnedModels(): readonly string[] {
  return useSyncExternalStore(subscribePins, getPinsSnapshot, getPinsSnapshot);
}

/** Toggle favorite pin for a model; returns true if now pinned. */
export function togglePinModel(selection: AiSelection): boolean {
  const key = modelSelectionKey(selection);
  const exists = pinned.includes(key);
  const next = exists ? pinned.filter((k) => k !== key) : [key, ...pinned];
  pinned = next;
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota or private mode */
  }
  emitPins();
  return !exists;
}

export function isModelPinned(
  selection: AiSelection,
  list: readonly string[] = pinned,
): boolean {
  return list.includes(modelSelectionKey(selection));
}

export function getAiEffort(): ModelEffort {
  return effort;
}

/** Current reasoning effort stop (`minimal` .. `max`), persisted locally. */
export function useAiEffort(): ModelEffort {
  return useSyncExternalStore(subscribeEffort, getEffortSnapshot, getEffortSnapshot);
}

export function setAiEffort(next: ModelEffort): void {
  if (effort === next) return;
  effort = next;
  try {
    localStorage.setItem(EFFORT_KEY, next);
  } catch {
    /* ignore storage quota or private mode */
  }
  emitEffort();
}
