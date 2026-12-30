/// <reference types="node" />
/**
 * Persisted keyed-idempotency store for Thylas Components (Line 1 · W1).
 *
 * Scopes every entry by `(namespace, commandId, idempotencyKey)` and binds
 * the request `argsHash` so replaying the same key with different arguments
 * is deterministically rejected as a `conflict`.
 */
import type { CommandResult } from '../../src/lib/component.ts';
import { sha256Hex } from '../../src/lib/hash.ts';
import type { ScopedStateStore } from './storage.ts';

export const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 500;
const IDEMPOTENCY_STATE_KEY = '__idempotency_receipts__';

export type IdempotencyEntry = {
  argsHash: string;
  result: CommandResult;
  recordedAt: string;
};

type IdempotencyBucket = {
  entries: Record<string, IdempotencyEntry>;
};

export interface IdempotencyStore {
  get(
    namespace: string,
    commandId: string,
    key: string,
    nowMs?: number,
  ): Promise<IdempotencyEntry | null>;
  save(
    namespace: string,
    commandId: string,
    key: string,
    argsHash: string,
    result: CommandResult,
    recordedAt?: string,
  ): Promise<void>;
}

function entryKey(commandId: string, key: string): string {
  return sha256Hex(`${commandId}::${key}`);
}

export function createIdempotencyStore(
  stateStore: ScopedStateStore,
  opts?: { ttlMs?: number; maxEntriesPerInstance?: number },
): IdempotencyStore {
  const ttlMs = opts?.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;
  const maxEntries = opts?.maxEntriesPerInstance ?? DEFAULT_MAX_ENTRIES;

  function prune(bucket: IdempotencyBucket, nowMs: number): boolean {
    let changed = false;
    const entries = bucket.entries;
    for (const [k, entry] of Object.entries(entries)) {
      const recordedMs = Date.parse(entry.recordedAt);
      if (!Number.isFinite(recordedMs) || nowMs - recordedMs > ttlMs) {
        delete entries[k];
        changed = true;
      }
    }
    const keys = Object.keys(entries);
    if (keys.length > maxEntries) {
      const sorted = keys.sort((a, b) => {
        const ta = Date.parse(entries[a]?.recordedAt ?? '') || 0;
        const tb = Date.parse(entries[b]?.recordedAt ?? '') || 0;
        return ta - tb;
      });
      const overflow = keys.length - maxEntries;
      for (let i = 0; i < overflow; i += 1) {
        const victim = sorted[i];
        if (victim) {
          delete entries[victim];
          changed = true;
        }
      }
    }
    return changed;
  }

  return {
    async get(namespace, commandId, key, nowMs = Date.now()) {
      const bucket = await stateStore.read<IdempotencyBucket>(namespace, IDEMPOTENCY_STATE_KEY);
      if (!bucket) return null;
      const hashed = entryKey(commandId, key);
      const entry = bucket.entries[hashed];
      if (!entry) return null;
      const recordedMs = Date.parse(entry.recordedAt);
      if (!Number.isFinite(recordedMs) || nowMs - recordedMs > ttlMs) {
        prune(bucket, nowMs);
        await stateStore.write(namespace, IDEMPOTENCY_STATE_KEY, bucket);
        return null;
      }
      return structuredClone(entry);
    },

    async save(namespace, commandId, key, argsHash, result, recordedAt = new Date().toISOString()) {
      const existing = await stateStore.read<IdempotencyBucket>(namespace, IDEMPOTENCY_STATE_KEY);
      const bucket: IdempotencyBucket = existing ?? { entries: {} };
      bucket.entries[entryKey(commandId, key)] = {
        argsHash,
        result: structuredClone(result),
        recordedAt,
      };
      const nowMs = Date.parse(recordedAt) || Date.now();
      prune(bucket, nowMs);
      await stateStore.write(namespace, IDEMPOTENCY_STATE_KEY, bucket);
    },
  };
}
