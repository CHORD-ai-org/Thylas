/**
 * Browser-local uploads. The bytes go to IndexedDB first; metadata goes into a
 * versioned localStorage envelope for synchronous reads, the same pattern the
 * notes and skills stores use. Nothing here talks to a server — this is the
 * local-first write surface, not a sync client.
 *
 * Why bytes are not in localStorage: a single 100 MB file would blow the
 * ~5 MB quota. The envelope keeps only the small fields the UI lists.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  FILE_MAX_BYTES,
  fileKindFromName,
  isSafeSegment,
  type FileKind,
} from '../lib/files';
import { uploadsDb, type StoredUpload } from '../services/files/localDb';
import type { FileItem } from '../data/types';

export type UploadRecord = {
  id: string;
  wsId: string;
  folderId: string | null;
  name: string;
  kind: FileKind;
  sizeBytes: number;
  updatedAt: number;
};

export type UploadResult =
  | { ok: true; item: UploadRecord }
  | { ok: false; reason: 'name' | 'kind' | 'too_large' | 'storage'; message: string };

type State = { version: 1; items: UploadRecord[] };
const KEY = 'thylas:uploads:v1';
const EMPTY: State = { version: 1, items: [] };

function validRecord(value: unknown): value is UploadRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<UploadRecord>;
  return (
    typeof r.id === 'string' && isSafeSegment(r.id) &&
    typeof r.wsId === 'string' && isSafeSegment(r.wsId) &&
    (r.folderId === null || (typeof r.folderId === 'string' && isSafeSegment(r.folderId))) &&
    typeof r.name === 'string' && r.name.length > 0 && r.name.length <= 255 && !r.name.includes('/') &&
    fileKindFromName(r.name) !== null && r.kind === fileKindFromName(r.name) &&
    typeof r.sizeBytes === 'number' && Number.isFinite(r.sizeBytes) && r.sizeBytes >= 0 && r.sizeBytes <= FILE_MAX_BYTES &&
    typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt)
  );
}

function read(): State {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<State>;
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) return EMPTY;
    return { version: 1, items: parsed.items.filter(validRecord) };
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
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* quota: the IndexedDB copy is still durable */
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUploads(): UploadRecord[] {
  return useSyncExternalStore(subscribe, () => snapshot.items, () => snapshot.items);
}

export function uploadsView(): UploadRecord[] {
  return snapshot.items;
}

export function uploadsIn(wsId: string, folderId?: string | null): UploadRecord[] {
  const all = snapshot.items.filter((item) => item.wsId === wsId);
  return folderId === undefined ? all : all.filter((item) => item.folderId === folderId);
}

export function getUpload(id: string | undefined): UploadRecord | undefined {
  return snapshot.items.find((item) => item.id === id);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatWhen(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** View-facing projection. A local upload is honest about its provenance. */
export function uploadFileItem(record: UploadRecord, url?: string | null): FileItem {
  const preview =
    url && (record.kind === 'pdf' || record.kind === 'csv' || record.kind === 'md' || record.kind === 'png')
      ? { kind: record.kind, url }
      : undefined;
  return {
    id: record.id,
    wsId: record.wsId,
    folderId: record.folderId,
    name: record.name,
    kind: record.kind,
    size: formatBytes(record.sizeBytes),
    updated: formatWhen(record.updatedAt),
    source: { kind: 'uploaded' },
    usedBy: [],
    ...(preview ? { preview } : {}),
  };
}

function newId(): string {
  const uuid = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `up-${uuid}`;
}

/** Validate before writing anything, so a bad file never leaves orphan bytes. */
export async function uploadFile(
  file: { name: string; size: number },
  bytes: Blob,
  wsId: string,
  folderId: string | null,
): Promise<UploadResult> {
  const name = file.name.trim();
  if (!name || name.length > 255 || name.includes('/') || name.includes('\\')) {
    return { ok: false, reason: 'name', message: 'The file name is empty or contains a path.' };
  }
  const kind = fileKindFromName(name);
  if (!kind) {
    return { ok: false, reason: 'kind', message: `Unsupported file type: ${name}.` };
  }
  if (!isSafeSegment(wsId) || (folderId !== null && !isSafeSegment(folderId))) {
    return { ok: false, reason: 'name', message: 'The workspace or folder id is not valid.' };
  }
  if (file.size > FILE_MAX_BYTES) {
    return { ok: false, reason: 'too_large', message: `${name} is over the 100 MB cap.` };
  }

  const item: UploadRecord = {
    id: newId(),
    wsId,
    folderId,
    name,
    kind,
    sizeBytes: file.size,
    updatedAt: Date.now(),
  };
  const stored: StoredUpload = { ...item, blob: bytes };
  try {
    await uploadsDb().put(stored);
  } catch {
    return { ok: false, reason: 'storage', message: `Could not store ${name} in this browser.` };
  }
  commit({ version: 1, items: [...snapshot.items, item] });
  return { ok: true, item };
}

export function removeUpload(id: string): void {
  commit({ version: 1, items: snapshot.items.filter((item) => item.id !== id) });
  void uploadsDb().remove(id).catch(() => {});
}

export function resetUploads(): void {
  commit({ version: 1, items: [] });
  void uploadsDb().clear().catch(() => {});
}

/**
 * One reconciliation between the mirror and the byte store, run once at start.
 * The database wins: a row without bytes is a broken upload, not a file.
 */
let hydrated: Promise<void> | null = null;

export function whenUploadsHydrated(): Promise<void> {
  hydrated ??= (async () => {
    const rows = await uploadsDb().getAll();
    const missing = new Set(snapshot.items.map((item) => item.id));
    const recovered: UploadRecord[] = [];
    for (const row of rows) {
      missing.delete(row.id);
      const meta: UploadRecord = {
        id: row.id,
        wsId: row.wsId,
        folderId: row.folderId,
        name: row.name,
        kind: row.kind,
        sizeBytes: row.sizeBytes,
        updatedAt: row.updatedAt,
      };
      if (validRecord(meta)) recovered.push(meta);
    }
    const next = [...snapshot.items.filter((item) => !missing.has(item.id)), ...recovered];
    commit({ version: 1, items: next });
  })().catch(() => {
    /* a failing database leaves the mirror as-is */
  });
  return hydrated;
}

/** Blob URLs are per-page and must be revoked by the caller. */
export async function uploadObjectUrl(id: string): Promise<string | null> {
  const row = await uploadsDb().get(id);
  return row ? URL.createObjectURL(row.blob) : null;
}

export function useUploadObjectUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let alive = true;
    let owned: string | null = null;
    void uploadObjectUrl(id).then((next) => {
      if (!alive) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      owned = next;
      setUrl(next);
    });
    return () => {
      alive = false;
      if (owned) URL.revokeObjectURL(owned);
      setUrl(null);
    };
  }, [id]);
  return url;
}
