/// <reference types="node" />
/**
 * Scoped state storage for Thylas Components (Line 1 · W1).
 *
 * Provides two drop-in backends behind the same `ScopedStateStore` interface:
 * - `createMemoryStateStore()` for fast isolated unit tests
 * - `createFileStateStore(rootDir)` for local atomic JSON persistence
 *
 * Security invariant: every read/write is strictly partitioned by `namespace`
 * and `key`, validated against path traversal, and cloned across boundaries
 * so callers cannot mutate persisted state in place.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { scopeKey, type ComponentScope } from '../../src/lib/component.ts';
import { sha256Hex } from '../../src/lib/hash.ts';

export interface ScopedStateStore {
  read<T = unknown>(namespace: string, key: string): Promise<T | null>;
  write<T = unknown>(namespace: string, key: string, value: T): Promise<void>;
  delete(namespace: string, key: string): Promise<void>;
}

const SAFE_SEGMENT = /^[A-Za-z0-9_.-]{1,120}$/;

function assertSafeSegment(value: string, label: string): string {
  if (!SAFE_SEGMENT.test(value) || value.includes('..') || value === '.') {
    throw new Error(`ScopedStateStore: invalid ${label} segment "${value}"`);
  }
  return value;
}

/** Builds a collision-free, filesystem-safe namespace for a ComponentInstance. */
export function buildInstanceNamespace(instanceId: string, scope: ComponentScope): string {
  const digest = sha256Hex(`${scopeKey(scope)}::${instanceId}`).slice(0, 16);
  const slug = instanceId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48) || 'component';
  return `${slug}--${digest}`;
}

/** In-memory isolated store (deep-clones values on read and write). */
export function createMemoryStateStore(): ScopedStateStore {
  const namespaces = new Map<string, Map<string, unknown>>();

  return {
    async read<T = unknown>(namespace: string, key: string): Promise<T | null> {
      const ns = assertSafeSegment(namespace, 'namespace');
      const k = assertSafeSegment(key, 'key');
      const bucket = namespaces.get(ns);
      if (!bucket || !bucket.has(k)) return null;
      return structuredClone(bucket.get(k)) as T;
    },

    async write<T = unknown>(namespace: string, key: string, value: T): Promise<void> {
      const ns = assertSafeSegment(namespace, 'namespace');
      const k = assertSafeSegment(key, 'key');
      let bucket = namespaces.get(ns);
      if (!bucket) {
        bucket = new Map();
        namespaces.set(ns, bucket);
      }
      bucket.set(k, structuredClone(value));
    },

    async delete(namespace: string, key: string): Promise<void> {
      const ns = assertSafeSegment(namespace, 'namespace');
      const k = assertSafeSegment(key, 'key');
      namespaces.get(ns)?.delete(k);
    },
  };
}

type DiskEnvelope = {
  version: 1;
  namespace: string;
  key: string;
  updatedAt: string;
  data: unknown;
};

/** Atomic local JSON file store (temp file + renameSync). */
export function createFileStateStore(rootDir: string): ScopedStateStore {
  const absRoot = resolve(rootDir);

  function filePathFor(namespace: string, key: string): { dir: string; file: string } {
    const ns = assertSafeSegment(namespace, 'namespace');
    const k = assertSafeSegment(key, 'key');
    const dir = join(absRoot, ns);
    const file = join(dir, `${k}.json`);
    return { dir, file };
  }

  return {
    async read<T = unknown>(namespace: string, key: string): Promise<T | null> {
      const { file } = filePathFor(namespace, key);
      if (!existsSync(file)) return null;
      const raw = readFileSync(file, 'utf8');
      const parsed = JSON.parse(raw) as DiskEnvelope;
      if (parsed?.version !== 1 || !('data' in parsed)) {
        throw new Error(`ScopedStateStore: corrupt envelope in ${file}`);
      }
      return structuredClone(parsed.data) as T;
    },

    async write<T = unknown>(namespace: string, key: string, value: T): Promise<void> {
      const { dir, file } = filePathFor(namespace, key);
      mkdirSync(dir, { recursive: true });
      const envelope: DiskEnvelope = {
        version: 1,
        namespace,
        key,
        updatedAt: new Date().toISOString(),
        data: structuredClone(value),
      };
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify(envelope, null, 2), 'utf8');
      renameSync(tmp, file);
    },

    async delete(namespace: string, key: string): Promise<void> {
      const { file } = filePathFor(namespace, key);
      if (existsSync(file)) rmSync(file, { force: true });
    },
  };
}
