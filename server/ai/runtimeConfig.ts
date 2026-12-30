/// <reference types="node" />
/**
 * Runtime AI provider configuration persisted locally with AES-256-GCM
 * encryption for API keys (reusing `server/integrations/crypto.ts`).
 *
 * Precedence per provider field:
 *   UI runtime override (.tmp/ai-providers/config.json) > .env.local / shell env > shipped default.
 *
 * Security invariants:
 * - Raw API keys are encrypted before touching disk and never returned in any
 *   API response or summary.
 * - Base URLs are validated with `isValidBaseUrl()` / `safeBaseUrl()` (https: or loopback http: only).
 * - Unknown provider IDs are rejected before writing.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  decryptSecret,
  encryptSecret,
  isEncryptedBlob,
  resolveEncryptionKey,
  type EncryptedBlob,
} from '../integrations/crypto.ts';
import {
  PROVIDER_IDS,
  defaultBaseUrlFor,
  maskApiKey,
  safeBaseUrl,
  type ProviderConfig,
  type ProviderId,
  type ServerConfig,
} from '../config.ts';
import type { AiKeySource } from '../../src/lib/ai.ts';

export type RuntimeProviderOverride = {
  /** `undefined` = inherit env; `""` = explicitly cleared/disabled; non-empty = override key. */
  apiKey?: string;
  /** Validated custom endpoint origin (empty/undefined = inherit env/default). */
  baseUrl?: string;
  /** Replacement model allowlist for this provider. */
  models?: string[];
  /** Default model inside this provider. */
  defaultModel?: string;
};

export type RuntimeAiConfig = {
  providers: Partial<Record<ProviderId, RuntimeProviderOverride>>;
  defaultProvider?: ProviderId;
  defaultModel?: string;
};

export type ProviderRuntimeMeta = {
  id: ProviderId;
  source: AiKeySource;
  keyHint: string;
  defaultBaseUrl: string;
  hasRuntimeOverride: boolean;
};

type DiskProviderEntry = {
  encryptedApiKey?: EncryptedBlob;
  keyCleared?: boolean;
  baseUrl?: string;
  models?: string[];
  defaultModel?: string;
};

type DiskFile = {
  version: 1;
  updatedAt: string;
  providers: Partial<Record<ProviderId, DiskProviderEntry>>;
  defaultProvider?: ProviderId;
  defaultModel?: string;
};

export function isKnownProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as string[]).includes(value);
}

export function sanitizeModelList(raw: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 160 || /\s/.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function mergeRuntimeConfig(
  base: ServerConfig,
  runtime: RuntimeAiConfig,
): { config: ServerConfig; meta: Record<ProviderId, ProviderRuntimeMeta> } {
  const meta = {} as Record<ProviderId, ProviderRuntimeMeta>;

  const providers: ProviderConfig[] = base.providers.map((envProvider) => {
    const override = runtime.providers[envProvider.id];
    const defaultBaseUrl = defaultBaseUrlFor(envProvider.id);

    const hasKeyOverride = override !== undefined && override.apiKey !== undefined;
    const apiKey = hasKeyOverride ? (override.apiKey ?? '').trim() : envProvider.apiKey;
    const source: AiKeySource =
      apiKey === '' ? 'none' : hasKeyOverride ? 'runtime' : 'env';

    const baseUrl =
      override?.baseUrl !== undefined && override.baseUrl.trim() !== ''
        ? safeBaseUrl(override.baseUrl, defaultBaseUrl)
        : override?.baseUrl === ''
          ? defaultBaseUrl
          : envProvider.baseUrl;

    const cleanModels =
      override?.models && override.models.length > 0
        ? sanitizeModelList(override.models)
        : [];
    const models = cleanModels.length > 0 ? cleanModels : [...envProvider.models];

    let defaultModel = envProvider.defaultModel;
    if (override?.defaultModel && models.includes(override.defaultModel)) {
      defaultModel = override.defaultModel;
    } else if (!models.includes(defaultModel)) {
      defaultModel = models[0] ?? defaultModel;
    }

    const hasRuntimeOverride = Boolean(
      override &&
        (override.apiKey !== undefined ||
          override.baseUrl !== undefined ||
          (override.models && override.models.length > 0) ||
          override.defaultModel !== undefined),
    );

    meta[envProvider.id] = {
      id: envProvider.id,
      source,
      keyHint: maskApiKey(apiKey),
      defaultBaseUrl,
      hasRuntimeOverride,
    };

    return {
      ...envProvider,
      apiKey,
      baseUrl,
      models,
      defaultModel,
    };
  });

  const configured = providers.filter((p) => p.apiKey !== '');
  let defaultProvider: ProviderId = base.defaultProvider;
  if (
    runtime.defaultProvider &&
    isKnownProviderId(runtime.defaultProvider) &&
    configured.some((p) => p.id === runtime.defaultProvider)
  ) {
    defaultProvider = runtime.defaultProvider;
  } else if (!configured.some((p) => p.id === defaultProvider)) {
    defaultProvider = configured[0]?.id ?? runtime.defaultProvider ?? base.defaultProvider;
  }

  const defaultProviderConfig =
    providers.find((p) => p.id === defaultProvider) ?? providers[0];
  let defaultModel = defaultProviderConfig?.defaultModel ?? base.defaultModel;
  if (
    runtime.defaultModel &&
    defaultProviderConfig &&
    defaultProviderConfig.models.includes(runtime.defaultModel)
  ) {
    defaultModel = runtime.defaultModel;
  } else if (
    !runtime.defaultModel &&
    defaultProvider === base.defaultProvider &&
    defaultProviderConfig?.models.includes(base.defaultModel)
  ) {
    defaultModel = base.defaultModel;
  }

  const deepseek = providers.find((p) => p.id === 'deepseek') ?? defaultProviderConfig;

  return {
    config: {
      ...base,
      apiKey: deepseek?.apiKey ?? base.apiKey,
      baseUrl: deepseek?.baseUrl ?? base.baseUrl,
      model: deepseek?.defaultModel ?? base.model,
      timeoutMs: deepseek?.timeoutMs ?? base.timeoutMs,
      providers,
      defaultProvider,
      defaultModel,
    },
    meta,
  };
}

export type RuntimeAiStore = {
  getEffective(): { config: ServerConfig; meta: Record<ProviderId, ProviderRuntimeMeta> };
  updateProvider(
    providerId: ProviderId,
    patch: RuntimeProviderOverride,
  ): { config: ServerConfig; meta: Record<ProviderId, ProviderRuntimeMeta> };
  clearProvider(
    providerId: ProviderId,
  ): { config: ServerConfig; meta: Record<ProviderId, ProviderRuntimeMeta> };
  setDefault(
    providerId: ProviderId,
    model?: string,
  ): { config: ServerConfig; meta: Record<ProviderId, ProviderRuntimeMeta> };
};

export function createRuntimeAiStore(
  base: ServerConfig,
  customDir?: string,
): RuntimeAiStore {
  const rootDir = resolve(customDir || join(base.storageDir || '.tmp', 'ai-providers'));
  const filePath = join(rootDir, 'config.json');

  let cachedKey: Buffer | null = null;
  const getKey = (): Buffer => {
    if (!cachedKey) {
      cachedKey = resolveEncryptionKey(base.connectorEncryptionKey, rootDir);
    }
    return cachedKey;
  };

  let state: RuntimeAiConfig = loadFromDisk();

  function loadFromDisk(): RuntimeAiConfig {
    if (!existsSync(filePath)) return { providers: {} };
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<DiskFile>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
        return { providers: {} };
      }
      const key = getKey();
      const providers: Partial<Record<ProviderId, RuntimeProviderOverride>> = {};
      if (parsed.providers && typeof parsed.providers === 'object') {
        for (const [id, entry] of Object.entries(parsed.providers)) {
          if (!isKnownProviderId(id) || !entry || typeof entry !== 'object') continue;
          const out: RuntimeProviderOverride = {};
          if (entry.keyCleared) {
            out.apiKey = '';
          } else if (isEncryptedBlob(entry.encryptedApiKey)) {
            try {
              out.apiKey = decryptSecret(entry.encryptedApiKey, key);
            } catch {
              /* Key file rotated or corrupted — ignore unreadable ciphertext rather than crashing. */
            }
          }
          if (typeof entry.baseUrl === 'string') out.baseUrl = entry.baseUrl;
          if (Array.isArray(entry.models)) {
            const clean = sanitizeModelList(
              entry.models.filter((m): m is string => typeof m === 'string'),
            );
            if (clean.length > 0) out.models = clean;
          }
          if (typeof entry.defaultModel === 'string' && entry.defaultModel.trim() !== '') {
            out.defaultModel = entry.defaultModel.trim();
          }
          if (Object.keys(out).length > 0) {
            providers[id] = out;
          }
        }
      }
      const defaultProvider =
        typeof parsed.defaultProvider === 'string' && isKnownProviderId(parsed.defaultProvider)
          ? parsed.defaultProvider
          : undefined;
      const defaultModel =
        typeof parsed.defaultModel === 'string' && parsed.defaultModel.trim() !== ''
          ? parsed.defaultModel.trim()
          : undefined;
      return { providers, defaultProvider, defaultModel };
    } catch {
      return { providers: {} };
    }
  }

  function persist(next: RuntimeAiConfig): void {
    mkdirSync(rootDir, { recursive: true });
    const key = getKey();
    const diskProviders: Partial<Record<ProviderId, DiskProviderEntry>> = {};
    for (const [id, entry] of Object.entries(next.providers)) {
      if (!isKnownProviderId(id) || !entry) continue;
      const diskEntry: DiskProviderEntry = {};
      if (entry.apiKey !== undefined) {
        if (entry.apiKey === '') {
          diskEntry.keyCleared = true;
        } else {
          diskEntry.encryptedApiKey = encryptSecret(entry.apiKey, key);
        }
      }
      if (entry.baseUrl !== undefined) diskEntry.baseUrl = entry.baseUrl;
      if (entry.models && entry.models.length > 0) diskEntry.models = entry.models;
      if (entry.defaultModel !== undefined) diskEntry.defaultModel = entry.defaultModel;
      if (Object.keys(diskEntry).length > 0) {
        diskProviders[id] = diskEntry;
      }
    }

    const payload: DiskFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      providers: diskProviders,
      ...(next.defaultProvider ? { defaultProvider: next.defaultProvider } : {}),
      ...(next.defaultModel ? { defaultModel: next.defaultModel } : {}),
    };
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmpPath, filePath);
    state = next;
  }

  return {
    getEffective() {
      return mergeRuntimeConfig(base, state);
    },

    updateProvider(providerId, patch) {
      const current = state.providers[providerId] ?? {};
      const nextEntry: RuntimeProviderOverride = { ...current };
      if (patch.apiKey !== undefined) {
        nextEntry.apiKey = patch.apiKey.trim();
      }
      if (patch.baseUrl !== undefined) {
        nextEntry.baseUrl = patch.baseUrl.trim().replace(/\/+$/, '');
      }
      if (patch.models !== undefined) {
        const clean = sanitizeModelList(patch.models);
        if (clean.length > 0) nextEntry.models = clean;
        else delete nextEntry.models;
      }
      if (patch.defaultModel !== undefined) {
        const trimmed = patch.defaultModel.trim();
        if (trimmed) nextEntry.defaultModel = trimmed;
        else delete nextEntry.defaultModel;
      }
      const nextProviders = { ...state.providers, [providerId]: nextEntry };
      const nextState: RuntimeAiConfig = { ...state, providers: nextProviders };
      persist(nextState);
      return mergeRuntimeConfig(base, state);
    },

    clearProvider(providerId) {
      const nextProviders = { ...state.providers };
      delete nextProviders[providerId];
      const nextState: RuntimeAiConfig = {
        ...state,
        providers: nextProviders,
        ...(state.defaultProvider === providerId
          ? { defaultProvider: undefined, defaultModel: undefined }
          : {}),
      };
      persist(nextState);
      return mergeRuntimeConfig(base, state);
    },

    setDefault(providerId, model) {
      const nextState: RuntimeAiConfig = {
        ...state,
        defaultProvider: providerId,
        defaultModel: model?.trim() || undefined,
      };
      persist(nextState);
      return mergeRuntimeConfig(base, state);
    },
  };
}
