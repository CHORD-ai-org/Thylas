import { useSyncExternalStore } from 'react';
import type { NoteSnapshot, WorkbenchTab } from '../lib/notes-workbench';

const SNAP_KEY = 'thylas:note-snapshots:v1';
const UI_TAB_KEY = 'thylas:note-workbench-tab:v1';
const MAX_PER_NOTE = 12;

type SnapshotStore = Record<string, NoteSnapshot[]>;

const hasStorage = () => typeof localStorage !== 'undefined';

function readSnapshots(): SnapshotStore {
  if (!hasStorage()) return {};
  try {
    const raw = localStorage.getItem(SNAP_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as SnapshotStore) : {};
  } catch {
    return {};
  }
}

function readTab(): WorkbenchTab {
  if (!hasStorage()) return 'outline';
  const raw = localStorage.getItem(UI_TAB_KEY);
  if (raw === 'outline' || raw === 'graph' || raw === 'ai' || raw === 'info') return raw;
  return 'outline';
}

let snapState: SnapshotStore | null = null;
let tabState: WorkbenchTab | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getSnaps(): SnapshotStore {
  snapState ??= readSnapshots();
  return snapState;
}

function persistSnaps(next: SnapshotStore) {
  snapState = next;
  if (hasStorage()) {
    try {
      localStorage.setItem(SNAP_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
  }
  notify();
}

export function saveNoteSnapshot(
  noteId: string,
  version: number,
  body: string,
  label?: string,
): NoteSnapshot {
  const all = getSnaps();
  const list = all[noteId] ?? [];
  /* Avoid creating duplicate consecutive snapshots with identical text unless manually labelled */
  const latest = list[0];
  if (latest && latest.body === body && !label) {
    return latest;
  }
  const snap: NoteSnapshot = {
    id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    version,
    savedAt: Date.now(),
    body,
    ...(label ? { label } : {}),
  };
  persistSnaps({
    ...all,
    [noteId]: [snap, ...list].slice(0, MAX_PER_NOTE),
  });
  return snap;
}

export function listNoteSnapshots(noteId: string): NoteSnapshot[] {
  return getSnaps()[noteId] ?? [];
}

export function useNoteSnapshots(noteId: string): NoteSnapshot[] {
  const all = useSyncExternalStore(subscribe, getSnaps, getSnaps);
  return all[noteId] ?? [];
}

export function setWorkbenchTab(tab: WorkbenchTab): void {
  tabState = tab;
  if (hasStorage()) localStorage.setItem(UI_TAB_KEY, tab);
  notify();
}

export function useWorkbenchTab(): WorkbenchTab {
  return useSyncExternalStore(
    subscribe,
    () => {
      tabState ??= readTab();
      return tabState;
    },
    () => 'outline',
  );
}
