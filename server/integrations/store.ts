/// <reference types="node" />
/**
 * Local encrypted JSON file store for live OAuth integrations.
 *
 * Designed behind the `IntegrationStore` interface so a future Postgres
 * implementation (`integrations` + `integration_events` tables) drops in
 * without changing any route handler.
 *
 * Security invariants:
 * - OAuth tokens are ALWAYS encrypted with AES-256-GCM before touching disk.
 * - Files are scoped per authenticated `ownerId` and written atomically.
 * - `toPublicIntegration()` strips tokens before any API response is sent.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import type {
  IntegrationActivity,
  LiveIntegration,
  LiveIntegrationStatus,
} from '../../src/lib/integrations.ts';
import {
  decryptSecret,
  encryptSecret,
  isEncryptedBlob,
  resolveEncryptionKey,
  type EncryptedBlob,
} from './crypto.ts';

const FILE_VERSION = 1;
const MAX_ACTIVITY = 40;

export type OAuthTokenSet = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  tokenType: string;
  scope: string;
};

export type StoredIntegration = {
  id: string;
  ownerId: string;
  appId: string;
  account: string;
  scope: 'personal' | 'org';
  owner: string;
  status: LiveIntegrationStatus;
  statusDetail?: string;
  granted: string[];
  rawScopes: string[];
  connectedAt: string;
  lastAccessedAt?: string;
  updatedAt: string;
  activity: IntegrationActivity[];
  tokens: OAuthTokenSet;
};

type DiskRecord = Omit<StoredIntegration, 'tokens'> & {
  encryptedTokens: EncryptedBlob;
};

type DiskEnvelope = {
  version: 1;
  integrations: DiskRecord[];
};

export type IntegrationStore = {
  root: string;
  /** Key used for signing OAuth state cookies as well as token encryption. */
  secretKey: Buffer;
  list: (ownerId: string) => StoredIntegration[];
  get: (ownerId: string, id: string) => StoredIntegration | null;
  findByAccount: (ownerId: string, appId: string, account: string) => StoredIntegration | null;
  upsert: (ownerId: string, record: StoredIntegration) => StoredIntegration;
  remove: (ownerId: string, id: string) => boolean;
  updateTokens: (
    ownerId: string,
    id: string,
    tokens: OAuthTokenSet,
    patch?: Partial<Pick<StoredIntegration, 'status' | 'statusDetail' | 'lastAccessedAt' | 'updatedAt'>>,
  ) => StoredIntegration | null;
  updateStatus: (
    ownerId: string,
    id: string,
    status: LiveIntegrationStatus,
    opts?: { detail?: string; lastAccessedAt?: string; updatedAt?: string },
  ) => StoredIntegration | null;
  appendActivity: (
    ownerId: string,
    id: string,
    entry: IntegrationActivity,
    lastAccessedAt?: string,
  ) => StoredIntegration | null;
};

function safeOwnerId(ownerId: string): string | null {
  return /^[A-Za-z0-9_.-]{1,80}$/.test(ownerId) && !ownerId.includes('..') ? ownerId : null;
}

export function toPublicIntegration(record: StoredIntegration): LiveIntegration {
  return {
    id: record.id,
    appId: record.appId,
    account: record.account,
    scope: record.scope,
    owner: record.owner,
    status: record.status,
    ...(record.statusDetail ? { statusDetail: record.statusDetail } : {}),
    granted: [...record.granted],
    rawScopes: [...record.rawScopes],
    connectedAt: record.connectedAt,
    ...(record.lastAccessedAt ? { lastAccessedAt: record.lastAccessedAt } : {}),
    activity: record.activity.map((entry) => ({ ...entry })),
  };
}

function parseTokens(raw: string): OAuthTokenSet | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const t = parsed as Partial<OAuthTokenSet>;
    if (typeof t.accessToken !== 'string' || typeof t.expiresAt !== 'number') return null;
    return {
      accessToken: t.accessToken,
      ...(typeof t.refreshToken === 'string' && t.refreshToken !== '' ? { refreshToken: t.refreshToken } : {}),
      expiresAt: t.expiresAt,
      tokenType: typeof t.tokenType === 'string' ? t.tokenType : 'Bearer',
      scope: typeof t.scope === 'string' ? t.scope : '',
    };
  } catch {
    return null;
  }
}

export function createFileIntegrationStore(rootDir: string, envEncryptionKey = ''): IntegrationStore {
  const root = isAbsolute(rootDir) ? rootDir : resolve(rootDir);
  let cachedKey: Buffer | null = null;
  const getKey = (): Buffer => {
    if (!cachedKey) cachedKey = resolveEncryptionKey(envEncryptionKey, root);
    return cachedKey;
  };

  const fileFor = (ownerId: string): string | null => {
    const safe = safeOwnerId(ownerId);
    return safe ? join(root, `${safe}.json`) : null;
  };

  const readOwnerRecords = (ownerId: string): StoredIntegration[] => {
    const file = fileFor(ownerId);
    if (!file || !existsSync(file)) return [];
    try {
      const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (typeof parsed !== 'object' || parsed === null) return [];
      const env = parsed as Partial<DiskEnvelope>;
      if (env.version !== FILE_VERSION || !Array.isArray(env.integrations)) return [];
      const key = getKey();
      const results: StoredIntegration[] = [];
      for (const raw of env.integrations) {
        if (typeof raw !== 'object' || raw === null) continue;
        const r = raw as Partial<DiskRecord>;
        if (
          typeof r.id !== 'string' ||
          typeof r.appId !== 'string' ||
          typeof r.account !== 'string' ||
          !isEncryptedBlob(r.encryptedTokens)
        ) {
          continue;
        }
        let tokens: OAuthTokenSet | null = null;
        try {
          tokens = parseTokens(decryptSecret(r.encryptedTokens, key));
        } catch {
          /* corrupted or wrong encryption key — surface as error without crashing */
          continue;
        }
        if (!tokens) continue;
        results.push({
          id: r.id,
          ownerId,
          appId: r.appId,
          account: r.account,
          scope: r.scope === 'org' ? 'org' : 'personal',
          owner: typeof r.owner === 'string' ? r.owner : ownerId,
          status:
            r.status === 'connected' || r.status === 'expired' || r.status === 'revoked' || r.status === 'error'
              ? r.status
              : 'connected',
          ...(typeof r.statusDetail === 'string' ? { statusDetail: r.statusDetail } : {}),
          granted: Array.isArray(r.granted) ? r.granted.filter((s): s is string => typeof s === 'string') : [],
          rawScopes: Array.isArray(r.rawScopes) ? r.rawScopes.filter((s): s is string => typeof s === 'string') : [],
          connectedAt: typeof r.connectedAt === 'string' ? r.connectedAt : new Date().toISOString(),
          ...(typeof r.lastAccessedAt === 'string' ? { lastAccessedAt: r.lastAccessedAt } : {}),
          updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
          activity: Array.isArray(r.activity)
            ? r.activity.filter(
                (a): a is IntegrationActivity =>
                  typeof a === 'object' && a !== null && typeof a.at === 'string' && typeof a.text === 'string',
              )
            : [],
          tokens,
        });
      }
      return results;
    } catch {
      return [];
    }
  };

  const writeOwnerRecords = (ownerId: string, records: StoredIntegration[]): void => {
    const file = fileFor(ownerId);
    if (!file) return;
    mkdirSync(root, { recursive: true });
    const key = getKey();
    const disk: DiskEnvelope = {
      version: FILE_VERSION,
      integrations: records.map(({ tokens, ...rest }) => ({
        ...rest,
        encryptedTokens: encryptSecret(JSON.stringify(tokens), key),
      })),
    };
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(disk, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, file);
  };

  const store: IntegrationStore = {
    root,
    get secretKey() {
      return getKey();
    },
    list(ownerId) {
      return readOwnerRecords(ownerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    get(ownerId, id) {
      return readOwnerRecords(ownerId).find((r) => r.id === id) ?? null;
    },
    findByAccount(ownerId, appId, account) {
      const needle = account.toLowerCase();
      return (
        readOwnerRecords(ownerId).find(
          (r) => r.appId === appId && r.account.toLowerCase() === needle,
        ) ?? null
      );
    },
    upsert(ownerId, record) {
      const existing = readOwnerRecords(ownerId);
      const next = [record, ...existing.filter((r) => r.id !== record.id)];
      writeOwnerRecords(ownerId, next);
      return record;
    },
    remove(ownerId, id) {
      const existing = readOwnerRecords(ownerId);
      const next = existing.filter((r) => r.id !== id);
      if (next.length === existing.length) return false;
      writeOwnerRecords(ownerId, next);
      return true;
    },
    updateTokens(ownerId, id, tokens, patch) {
      const existing = readOwnerRecords(ownerId);
      let updated: StoredIntegration | null = null;
      const next = existing.map((r) => {
        if (r.id !== id) return r;
        updated = {
          ...r,
          ...patch,
          tokens: {
            ...tokens,
            // Preserve existing refresh token if Google omits it on refresh.
            refreshToken: tokens.refreshToken ?? r.tokens.refreshToken,
          },
          updatedAt: patch?.updatedAt ?? new Date().toISOString(),
        };
        return updated;
      });
      if (!updated) return null;
      writeOwnerRecords(ownerId, next);
      return updated;
    },
    updateStatus(ownerId, id, status, opts) {
      const existing = readOwnerRecords(ownerId);
      let updated: StoredIntegration | null = null;
      const next = existing.map((r) => {
        if (r.id !== id) return r;
        updated = {
          ...r,
          status,
          statusDetail: opts?.detail,
          ...(opts?.lastAccessedAt ? { lastAccessedAt: opts.lastAccessedAt } : {}),
          updatedAt: opts?.updatedAt ?? new Date().toISOString(),
        };
        return updated;
      });
      if (!updated) return null;
      writeOwnerRecords(ownerId, next);
      return updated;
    },
    appendActivity(ownerId, id, entry, lastAccessedAt) {
      const existing = readOwnerRecords(ownerId);
      let updated: StoredIntegration | null = null;
      const next = existing.map((r) => {
        if (r.id !== id) return r;
        updated = {
          ...r,
          ...(lastAccessedAt ? { lastAccessedAt } : {}),
          updatedAt: entry.at,
          activity: [entry, ...r.activity].slice(0, MAX_ACTIVITY),
        };
        return updated;
      });
      if (!updated) return null;
      writeOwnerRecords(ownerId, next);
      return updated;
    },
  };

  return store;
}
