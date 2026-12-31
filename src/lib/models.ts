/**
 * Pure model catalog metadata, human-readable naming, search filtering, and
 * grouping helpers for the unified Thylas model switching experience.
 *
 * Layered strictly on top of the server's `/api/ai/status` allowlist without
 * changing any wire contract; unknown operator-configured model IDs receive
 * clean automatic formatting and never break the picker.
 */
import type { AiProviderSummary, AiSelection } from './ai';

export type ModelTier = 'reasoning' | 'balanced' | 'fast' | 'router';

export const MODEL_EFFORT_LEVELS = ['minimal', 'low', 'medium', 'high', 'max'] as const;
export type ModelEffort = (typeof MODEL_EFFORT_LEVELS)[number];

export const MODEL_EFFORT_LABEL: Record<ModelEffort, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  max: 'Max',
};

export function isModelEffort(value: unknown): value is ModelEffort {
  return typeof value === 'string' && (MODEL_EFFORT_LEVELS as readonly string[]).includes(value);
}

export type ProviderMeta = {
  id: string;
  label: string;
  shortLabel: string;
  keyEnv: string;
  accent: string;
  tagline: string;
};

export type ModelMeta = {
  provider: string;
  model: string;
  key: string;
  displayName: string;
  tagline: string;
  tier: ModelTier;
  tierLabel: string;
  contextLabel: string | null;
};

export type CatalogModelEntry = {
  selection: AiSelection;
  providerLabel: string;
  configured: boolean;
  pinned: boolean;
  meta: ModelMeta;
};

export type CatalogProviderGroup = {
  provider: AiProviderSummary;
  providerMeta: ProviderMeta;
  entries: CatalogModelEntry[];
};

const TIER_LABEL: Record<ModelTier, string> = {
  reasoning: 'Reasoning',
  balanced: 'Balanced',
  fast: 'Fast',
  router: 'Router',
};

const PROVIDER_META: Record<string, ProviderMeta> = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    keyEnv: 'DEEPSEEK_API_KEY',
    accent: '#4D6BFE',
    tagline: 'High-efficiency general & chain-of-thought models',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    keyEnv: 'OPENAI_API_KEY',
    accent: '#10A37F',
    tagline: 'Versatile multimodal GPT & o-series models',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    shortLabel: 'Claude',
    keyEnv: 'ANTHROPIC_API_KEY',
    accent: '#D97757',
    tagline: 'Editorial precision, long-context analysis & coding',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    keyEnv: 'OPENROUTER_API_KEY',
    accent: '#7C6EF6',
    tagline: 'Unified multi-provider gateway with automatic routing',
  },
  kimi: {
    id: 'kimi',
    label: 'Kimi (Moonshot)',
    shortLabel: 'Kimi',
    keyEnv: 'KIMI_API_KEY',
    accent: '#3B82F6',
    tagline: 'Long-context Chinese & English research synthesis',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    keyEnv: 'GEMINI_API_KEY',
    accent: '#4285F4',
    tagline: 'Multimodal long-context reasoning models',
  },
};

type KnownModelSpec = {
  displayName: string;
  tagline: string;
  tier: ModelTier;
  contextLabel: string | null;
};

const KNOWN_MODELS: Record<string, KnownModelSpec> = {
  /* DeepSeek (V4 / V4.1 flagship + legacy aliases) */
  'deepseek-flash': {
    displayName: 'DeepSeek V4.1 Flash',
    tagline: 'Multimodal daily & thinking model',
    tier: 'fast',
    contextLabel: '1M',
  },
  'deepseek-v4-pro': {
    displayName: 'DeepSeek V4 Pro',
    tagline: 'Flagship MoE reasoning & coding',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'deepseek-chat': {
    displayName: 'DeepSeek Chat',
    tagline: 'Legacy alias (routes to V4.1 Flash)',
    tier: 'balanced',
    contextLabel: '1M',
  },
  'deepseek-reasoner': {
    displayName: 'DeepSeek Reasoner',
    tagline: 'Deep step-by-step reasoning & math',
    tier: 'reasoning',
    contextLabel: '128K',
  },
  'deepseek-r1': {
    displayName: 'DeepSeek R1',
    tagline: 'Deliberative multi-step reasoning',
    tier: 'reasoning',
    contextLabel: '128K',
  },
  'deepseek-v3': {
    displayName: 'DeepSeek V3',
    tagline: 'Generalist synthesis & structured analysis',
    tier: 'balanced',
    contextLabel: '128K',
  },

  /* OpenAI (GPT-6 family + legacy aliases) */
  'gpt-6.3-astra': {
    displayName: 'GPT-6.3 Astra',
    tagline: 'Flagship reasoning, coding & agents',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'gpt-6.2-sol': {
    displayName: 'GPT-6.2 Sol',
    tagline: 'Balanced everyday workhorse & coding',
    tier: 'balanced',
    contextLabel: '1M',
  },
  'gpt-6.1-terra': {
    displayName: 'GPT-6.1 Terra',
    tagline: 'Visual reasoning & computer use',
    tier: 'balanced',
    contextLabel: '1M',
  },
  'gpt-6-luna': {
    displayName: 'GPT-6 Luna',
    tagline: 'Ultra-fast lightweight high-volume model',
    tier: 'fast',
    contextLabel: '1M',
  },
  'gpt-4o': {
    displayName: 'GPT-4o',
    tagline: 'Strong all-around writing & analysis',
    tier: 'balanced',
    contextLabel: '128K',
  },
  'gpt-4o-mini': {
    displayName: 'GPT-4o Mini',
    tagline: 'Quick drafts, triage & lightweight Q&A',
    tier: 'fast',
    contextLabel: '128K',
  },
  'gpt-4.1': {
    displayName: 'GPT-4.1',
    tagline: 'High-precision instruction following & code',
    tier: 'balanced',
    contextLabel: '1M',
  },
  'gpt-4.1-mini': {
    displayName: 'GPT-4.1 Mini',
    tagline: 'Fast, accurate everyday workhorse',
    tier: 'fast',
    contextLabel: '1M',
  },
  o3: {
    displayName: 'OpenAI o3',
    tagline: 'Hard problem solving & deep deduction',
    tier: 'reasoning',
    contextLabel: '200K',
  },
  'o3-mini': {
    displayName: 'OpenAI o3-mini',
    tagline: 'Compact stem & code reasoning',
    tier: 'reasoning',
    contextLabel: '200K',
  },
  'o4-mini': {
    displayName: 'OpenAI o4-mini',
    tagline: 'Fast analytical & technical reasoning',
    tier: 'reasoning',
    contextLabel: '200K',
  },

  /* Anthropic (Claude 5.6 / 5.5 / Fable 5.2 + legacy aliases) */
  'claude-fable-5-2': {
    displayName: 'Claude Fable 5.2',
    tagline: 'Frontier multi-repo reasoning & agents',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'claude-opus-5-6': {
    displayName: 'Claude Opus 5.6',
    tagline: 'Deep agentic coding & knowledge work',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'claude-sonnet-5-6': {
    displayName: 'Claude Sonnet 5.6',
    tagline: 'Best balance of speed & intelligence',
    tier: 'balanced',
    contextLabel: '1M',
  },
  'claude-haiku-5-5': {
    displayName: 'Claude Haiku 5.5',
    tagline: 'High-volume, low-latency routing & Q&A',
    tier: 'fast',
    contextLabel: '1M',
  },
  'claude-sonnet-4-5': {
    displayName: 'Claude Sonnet 4.5',
    tagline: 'Balanced writing, synthesis & code',
    tier: 'balanced',
    contextLabel: '200K',
  },
  'claude-sonnet-4-6': {
    displayName: 'Claude Sonnet 4.6',
    tagline: 'Balanced reasoning & craft',
    tier: 'balanced',
    contextLabel: '200K',
  },
  'claude-opus-4-5': {
    displayName: 'Claude Opus 4.5',
    tagline: 'Deep long-form research & design',
    tier: 'reasoning',
    contextLabel: '200K',
  },
  'claude-opus-4-6': {
    displayName: 'Claude Opus 4.6',
    tagline: 'Deep architecture & synthesis',
    tier: 'reasoning',
    contextLabel: '200K',
  },
  'claude-haiku-4-5': {
    displayName: 'Claude Haiku 4.5',
    tagline: 'Instant summaries & quick edits',
    tier: 'fast',
    contextLabel: '200K',
  },

  /* Kimi (Moonshot K3 family + legacy K2) */
  'kimi-k3.1-pro': {
    displayName: 'Kimi K3.1 Pro',
    tagline: 'Flagship MoE with native vision',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'kimi-k3.2-flash': {
    displayName: 'Kimi K3.2 Flash',
    tagline: 'High-speed long-context daily driver',
    tier: 'fast',
    contextLabel: '1M',
  },
  'kimi-k2.6': {
    displayName: 'Kimi K2.6',
    tagline: 'Long-context synthesis & agentic tasks',
    tier: 'balanced',
    contextLabel: '256K',
  },
  'kimi-k2.5': {
    displayName: 'Kimi K2.5',
    tagline: 'Fast bilingual analysis & drafting',
    tier: 'fast',
    contextLabel: '256K',
  },

  /* OpenRouter defaults */
  'anthropic/claude-sonnet-5-6': {
    displayName: 'Claude Sonnet 5.6 (Router)',
    tagline: 'Anthropic route via OpenRouter',
    tier: 'router',
    contextLabel: '1M',
  },
  'openai/gpt-6.2-sol': {
    displayName: 'GPT-6.2 Sol (Router)',
    tagline: 'OpenAI route via OpenRouter',
    tier: 'router',
    contextLabel: '1M',
  },
  'deepseek/deepseek-flash': {
    displayName: 'DeepSeek V4.1 Flash (Router)',
    tagline: 'DeepSeek route via OpenRouter',
    tier: 'router',
    contextLabel: '1M',
  },
  'google/gemini-3.8-flash': {
    displayName: 'Gemini 3.8 Flash (Router)',
    tagline: 'Google route via OpenRouter',
    tier: 'router',
    contextLabel: '1M',
  },
  'openai/gpt-4o-mini': {
    displayName: 'GPT-4o Mini (Router)',
    tagline: 'Quick OpenAI route via OpenRouter',
    tier: 'router',
    contextLabel: '128K',
  },
  'deepseek/deepseek-chat': {
    displayName: 'DeepSeek Chat (Router)',
    tagline: 'DeepSeek route via OpenRouter',
    tier: 'router',
    contextLabel: '128K',
  },

  /* Gemini (4 / 3.8 + legacy 2.5) */
  'gemini-4-carbon': {
    displayName: 'Gemini 4 Carbon',
    tagline: 'Flagship reasoning, science & code',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'gemini-3.8-flash': {
    displayName: 'Gemini 3.8 Flash',
    tagline: 'High-efficiency multimodal everyday model',
    tier: 'fast',
    contextLabel: '1M',
  },
  'gemini-2.5-pro': {
    displayName: 'Gemini 2.5 Pro',
    tagline: 'Deep multimodal & long-context reasoning',
    tier: 'reasoning',
    contextLabel: '1M',
  },
  'gemini-2.5-flash': {
    displayName: 'Gemini 2.5 Flash',
    tagline: 'Low-latency multimodal everyday model',
    tier: 'fast',
    contextLabel: '1M',
  },
};

export function modelSelectionKey(selection: AiSelection): string {
  return `${selection.provider}/${selection.model}`;
}

/** Parses `provider/model` (preserving nested OpenRouter model IDs like `openrouter/openai/gpt-4o-mini`). */
export function parseModelKey(raw: string): { provider: string | null; model: string } {
  const trimmed = raw.trim();
  const slash = trimmed.indexOf('/');
  if (slash <= 0) return { provider: null, model: trimmed };
  const head = trimmed.slice(0, slash);
  const rest = trimmed.slice(slash + 1);
  if (PROVIDER_META[head]) return { provider: head, model: rest };
  return { provider: null, model: trimmed };
}

export function providerMetaOf(providerId: string, fallbackLabel?: string): ProviderMeta {
  const known = PROVIDER_META[providerId.toLowerCase()];
  if (known) {
    return fallbackLabel ? { ...known, label: fallbackLabel } : known;
  }
  const cleanLabel = fallbackLabel || humanizeToken(providerId);
  return {
    id: providerId,
    label: cleanLabel,
    shortLabel: cleanLabel,
    keyEnv: `${providerId.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`,
    accent: '#8E8E93',
    tagline: 'Custom server-configured model provider',
  };
}

function humanizeToken(token: string): string {
  const upper = new Set(['gpt', 'ai', 'r1', 'v2', 'v3', 'k2', 'o1', 'o3', 'o4', 'pro', 'max']);
  return token
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      const low = part.toLowerCase();
      if (low === 'gpt') return 'GPT';
      if (low === 'deepseek') return 'DeepSeek';
      if (low === 'openai') return 'OpenAI';
      if (low === 'openrouter') return 'OpenRouter';
      if (upper.has(low)) return low.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function inferTier(providerId: string, modelId: string): ModelTier {
  const low = modelId.toLowerCase();
  if (providerId === 'openrouter') return 'router';
  if (/(reasoner|\br1\b|\bo[134]\b|think|opus|fable|astra|carbon|\bpro\b)/.test(low)) return 'reasoning';
  if (/(mini|haiku|flash|lite|nano|turbo|luna)/.test(low)) return 'fast';
  return 'balanced';
}

export function modelMetaOf(providerId: string, modelId: string): ModelMeta {
  const key = `${providerId}/${modelId}`;
  const exact = KNOWN_MODELS[modelId] ?? KNOWN_MODELS[modelId.split('/').pop() ?? ''];
  if (exact) {
    const isRouted = providerId === 'openrouter' && !KNOWN_MODELS[modelId];
    return {
      provider: providerId,
      model: modelId,
      key,
      displayName: isRouted ? `${exact.displayName} (Router)` : exact.displayName,
      tagline: exact.tagline,
      tier: isRouted ? 'router' : exact.tier,
      tierLabel: TIER_LABEL[isRouted ? 'router' : exact.tier],
      contextLabel: exact.contextLabel,
    };
  }
  const tail = modelId.includes('/') ? modelId.slice(modelId.indexOf('/') + 1) : modelId;
  const tier = inferTier(providerId, modelId);
  return {
    provider: providerId,
    model: modelId,
    key,
    displayName: humanizeToken(tail),
    tagline: providerId === 'openrouter' ? 'Routed via OpenRouter' : 'Server-configured model',
    tier,
    tierLabel: TIER_LABEL[tier],
    contextLabel: null,
  };
}

/** Formats a stored message model tag (`provider/model` or bare `model`) for display. */
export function formatMessageModel(raw: string): { provider: string | null; label: string; raw: string } {
  const parsed = parseModelKey(raw);
  if (!parsed.model) return { provider: null, label: raw, raw };
  if (parsed.provider) {
    const meta = modelMetaOf(parsed.provider, parsed.model);
    return { provider: parsed.provider, label: meta.displayName, raw };
  }
  const exact = KNOWN_MODELS[parsed.model];
  return {
    provider: null,
    label: exact ? exact.displayName : parsed.model,
    raw,
  };
}

export function matchesModelQuery(meta: ModelMeta, providerLabel: string, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [
    meta.displayName,
    meta.model,
    meta.provider,
    providerLabel,
    meta.tagline,
    meta.tierLabel,
    meta.contextLabel ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return tokens.every((tok) => haystack.includes(tok));
}

export function buildModelCatalog(
  providers: readonly AiProviderSummary[],
  pinnedKeys: readonly string[],
  query = '',
): {
  pinned: CatalogModelEntry[];
  readyGroups: CatalogProviderGroup[];
  unconfiguredGroups: CatalogProviderGroup[];
  flatSelectable: CatalogModelEntry[];
  totalModels: number;
  readyModelsCount: number;
} {
  const pinSet = new Set(pinnedKeys);
  const pinned: CatalogModelEntry[] = [];
  const readyGroups: CatalogProviderGroup[] = [];
  const unconfiguredGroups: CatalogProviderGroup[] = [];
  let totalModels = 0;
  let readyModelsCount = 0;

  for (const provider of providers) {
    const providerMeta = providerMetaOf(provider.id, provider.label);
    const matchedEntries: CatalogModelEntry[] = [];

    for (const modelId of provider.models) {
      totalModels += 1;
      if (provider.configured) readyModelsCount += 1;
      const selection: AiSelection = { provider: provider.id, model: modelId };
      const meta = modelMetaOf(provider.id, modelId);
      if (!matchesModelQuery(meta, providerMeta.label, query)) continue;
      const isPinned = pinSet.has(meta.key);
      const entry: CatalogModelEntry = {
        selection,
        providerLabel: providerMeta.label,
        configured: provider.configured,
        pinned: isPinned,
        meta,
      };
      matchedEntries.push(entry);
      if (isPinned && provider.configured) {
        pinned.push(entry);
      }
    }

    if (matchedEntries.length > 0) {
      const group: CatalogProviderGroup = {
        provider,
        providerMeta,
        entries: matchedEntries,
      };
      if (provider.configured) readyGroups.push(group);
      else unconfiguredGroups.push(group);
    }
  }

  /* Keep pinned entries ordered by the user's pin order. */
  pinned.sort((a, b) => pinnedKeys.indexOf(a.meta.key) - pinnedKeys.indexOf(b.meta.key));

  /* Keyboard-selectable list mirrors visual top-to-bottom order (deduplicated). */
  const flatSelectable: CatalogModelEntry[] = [];
  const seen = new Set<string>();
  for (const entry of pinned) {
    seen.add(entry.meta.key);
    flatSelectable.push(entry);
  }
  for (const group of readyGroups) {
    for (const entry of group.entries) {
      if (seen.has(entry.meta.key)) continue;
      seen.add(entry.meta.key);
      flatSelectable.push(entry);
    }
  }

  return {
    pinned,
    readyGroups,
    unconfiguredGroups,
    flatSelectable,
    totalModels,
    readyModelsCount,
  };
}
