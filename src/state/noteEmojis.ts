/**
 * Per-note emoji icons — stored separately from `thylas:notes:v1` (same
 * pattern as `bookmarks.ts`) so the core Note schema never requires migration.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'thylas:note-emojis:v1';

type EmojiMap = Record<string, string>;

const hasStorage = () => typeof localStorage !== 'undefined';

function read(): EmojiMap {
  if (!hasStorage()) return {};
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: EmojiMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim().length > 0 && v.length <= 16) {
        out[k] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

let snapshot: EmojiMap | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): EmojiMap {
  snapshot ??= read();
  return snapshot;
}

function commit(next: EmojiMap): void {
  snapshot = next;
  if (hasStorage()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
  }
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useNoteEmojis(): EmojiMap {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getNoteEmoji(noteId: string): string | undefined {
  return getSnapshot()[noteId];
}

export function setNoteEmoji(noteId: string, emoji: string): void {
  const clean = emoji.trim();
  if (!clean) {
    clearNoteEmoji(noteId);
    return;
  }
  commit({ ...getSnapshot(), [noteId]: clean });
}

export function clearNoteEmoji(noteId: string): void {
  const current = getSnapshot();
  if (!(noteId in current)) return;
  const next = { ...current };
  delete next[noteId];
  commit(next);
}

export function resetNoteEmojis(): void {
  commit({});
}
