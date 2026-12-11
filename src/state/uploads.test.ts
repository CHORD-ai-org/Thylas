import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FILE_MAX_BYTES } from '../lib/files';
import type { StoredUpload, UploadsDb } from '../services/files/localDb';

/**
 * Uploads are local-first: the byte store is the durable truth, the envelope
 * is the synchronous mirror. The shared store outlives module resets exactly
 * as IndexedDB outlives a page reload.
 */
const storage = new Map<string, string>();
const rows = new Map<string, StoredUpload>();

function sharedDb(): UploadsDb {
  return {
    async getAll() {
      return [...rows.values()];
    },
    async get(id) {
      return rows.get(id);
    },
    async put(item) {
      rows.set(item.id, item);
    },
    async remove(id) {
      rows.delete(id);
    },
    async clear() {
      rows.clear();
    },
  };
}

const fresh = async () => {
  vi.resetModules();
  const db = await import('../services/files/localDb');
  db.__setUploadsDbForTest(sharedDb());
  return import('./uploads');
};

beforeEach(() => {
  storage.clear();
  rows.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });
});

describe('upload', () => {
  it('keeps bytes in the database and a small record in the envelope', async () => {
    const store = await fresh();
    const file = new File(['hello'], 'notes.md', { type: 'text/markdown' });
    const result = await store.uploadFile(file, file, 'ws-research', 'fd-datasets');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.item.kind).toBe('md');
    expect(result.item.name).toBe('notes.md');
    expect(rows.get(result.item.id)?.blob).toBe(file);
    expect(JSON.parse(storage.get('thylas:uploads:v1') ?? '{}').items).toHaveLength(1);
    expect(store.uploadsIn('ws-research', 'fd-datasets')).toHaveLength(1);
  });

  it('rejects unsupported kinds and oversized files before storing bytes', async () => {
    const store = await fresh();
    const exe = new File(['x'], 'tool.exe');
    expect(await store.uploadFile(exe, exe, 'ws-research', null)).toMatchObject({
      ok: false,
      reason: 'kind',
    });
    const huge = new File(['x'], 'big.csv');
    Object.defineProperty(huge, 'size', { value: FILE_MAX_BYTES + 1 });
    expect(await store.uploadFile(huge, huge, 'ws-research', null)).toMatchObject({
      ok: false,
      reason: 'too_large',
    });
    expect(rows.size).toBe(0);
    expect(store.uploadsView()).toHaveLength(0);
  });

  it('restores the mirror from the byte store after a localStorage wipe', async () => {
    const first = await fresh();
    const file = new File(['a,b\n1,2'], 'data.csv');
    const result = await first.uploadFile(file, file, 'ws-research', null);
    expect(result.ok).toBe(true);

    storage.clear();
    const second = await fresh();
    expect(second.uploadsView()).toHaveLength(0);
    await second.whenUploadsHydrated();
    expect(second.uploadsView()).toHaveLength(1);
    expect(JSON.parse(storage.get('thylas:uploads:v1') ?? '{}').items).toHaveLength(1);
  });

  it('drops mirror rows whose bytes are gone', async () => {
    const first = await fresh();
    const file = new File(['hi'], 'note.txt');
    expect((await first.uploadFile(file, file, 'ws-research', null)).ok).toBe(true);
    rows.clear();

    const second = await fresh();
    await second.whenUploadsHydrated();
    expect(second.uploadsView()).toHaveLength(0);
  });

  it('removes both the record and the bytes', async () => {
    const store = await fresh();
    const file = new File(['hi'], 'note.txt');
    const result = await store.uploadFile(file, file, 'ws-research', null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    store.removeUpload(result.item.id);
    await Promise.resolve();
    expect(store.uploadsView()).toHaveLength(0);
    expect(rows.size).toBe(0);
  });
});
