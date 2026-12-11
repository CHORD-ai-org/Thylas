/**
 * Uploaded bytes live in the browser's own IndexedDB. Metadata is mirrored in
 * the uploads store envelope for synchronous reads; the database is the durable
 * copy that survives a localStorage wipe.
 *
 * The in-memory fallback keeps unit tests and pre-renders working without a
 * browser database. It is never chosen when IndexedDB exists.
 */
import type { FileKind } from '../../lib/files';

export type StoredUpload = {
  id: string;
  wsId: string;
  folderId: string | null;
  name: string;
  kind: FileKind;
  sizeBytes: number;
  updatedAt: number;
  blob: Blob;
};

export type UploadsDb = {
  getAll(): Promise<StoredUpload[]>;
  get(id: string): Promise<StoredUpload | undefined>;
  put(item: StoredUpload): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
};

const DB_NAME = 'thylas-uploads';
const DB_VERSION = 1;
const STORE = 'uploads';

const hasIndexedDb = (): boolean => typeof indexedDB !== 'undefined' && indexedDB !== null;

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('uploads: IndexedDB open failed'));
  });
}

function run<T>(make: () => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const pending = make();
    pending.onsuccess = () => resolve(pending.result);
    pending.onerror = () => reject(pending.error ?? new Error('uploads: IndexedDB request failed'));
  });
}

function createIdbUploadsDb(): UploadsDb {
  let opening: Promise<IDBDatabase> | null = null;
  const ready = (): Promise<IDBDatabase> => (opening ??= idbOpen());
  const openStore = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => {
    const db = await ready();
    return db.transaction(STORE, mode).objectStore(STORE);
  };

  return {
    async getAll() {
      const objectStore = await openStore('readonly');
      return (await run(() => objectStore.getAll())) as StoredUpload[];
    },
    async get(id) {
      const objectStore = await openStore('readonly');
      return (await run(() => objectStore.get(id))) as StoredUpload | undefined;
    },
    async put(item) {
      const objectStore = await openStore('readwrite');
      await run(() => objectStore.put(item));
    },
    async remove(id) {
      const objectStore = await openStore('readwrite');
      await run(() => objectStore.delete(id));
    },
    async clear() {
      const objectStore = await openStore('readwrite');
      await run(() => objectStore.clear());
    },
  };
}

function createMemoryUploadsDb(): UploadsDb {
  const rows = new Map<string, StoredUpload>();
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

let instance: UploadsDb | null = null;

export function uploadsDb(): UploadsDb {
  instance ??= hasIndexedDb() ? createIdbUploadsDb() : createMemoryUploadsDb();
  return instance;
}

/** Test seam: a shared store can outlive module resets, like a real database. */
export function __setUploadsDbForTest(db: UploadsDb | null): void {
  instance = db;
}

export { hasIndexedDb };
