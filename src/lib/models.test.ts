import { describe, expect, it } from 'vitest';
import type { AiProviderSummary } from './ai';
import {
  MODEL_EFFORT_LABEL,
  MODEL_EFFORT_LEVELS,
  buildModelCatalog,
  formatMessageModel,
  isModelEffort,
  matchesModelQuery,
  modelMetaOf,
  parseModelKey,
  providerMetaOf,
} from './models';

const SAMPLE_PROVIDERS: AiProviderSummary[] = [
  { id: 'deepseek', label: 'DeepSeek', models: ['deepseek-chat', 'deepseek-reasoner'], configured: true },
  { id: 'anthropic', label: 'Anthropic', models: ['claude-sonnet-4-5', 'claude-haiku-4-5'], configured: true },
  { id: 'openai', label: 'OpenAI', models: ['gpt-4o-mini', 'gpt-4o'], configured: false },
];

describe('models catalog metadata & helpers', () => {
  it('resolves known providers and models with clean human names and tiers', () => {
    const deepseek = modelMetaOf('deepseek', 'deepseek-reasoner');
    expect(deepseek.displayName).toBe('DeepSeek Reasoner');
    expect(deepseek.tier).toBe('reasoning');
    expect(deepseek.contextLabel).toBe('128K');

    const claude = modelMetaOf('anthropic', 'claude-sonnet-4-5');
    expect(claude.displayName).toBe('Claude Sonnet 4.5');
    expect(claude.tier).toBe('balanced');

    expect(providerMetaOf('anthropic').keyEnv).toBe('ANTHROPIC_API_KEY');
  });

  it('gracefully humanizes unknown operator-configured models and providers', () => {
    const custom = modelMetaOf('openai', 'gpt-5-mini-preview');
    expect(custom.displayName).toBe('GPT 5 Mini Preview');
    expect(custom.tier).toBe('fast');

    const unknownProvider = providerMetaOf('mistral-local');
    expect(unknownProvider.keyEnv).toBe('MISTRAL_LOCAL_API_KEY');
    expect(unknownProvider.label).toBe('Mistral Local');
  });

  it('parses provider/model strings including nested OpenRouter IDs', () => {
    expect(parseModelKey('deepseek/deepseek-chat')).toEqual({
      provider: 'deepseek',
      model: 'deepseek-chat',
    });
    expect(parseModelKey('openrouter/openai/gpt-4o-mini')).toEqual({
      provider: 'openrouter',
      model: 'openai/gpt-4o-mini',
    });
    expect(formatMessageModel('deepseek/deepseek-chat')).toEqual({
      provider: 'deepseek',
      label: 'DeepSeek Chat',
      raw: 'deepseek/deepseek-chat',
    });
  });

  it('partitions ready vs unconfigured providers, surfaces pinned models first, and filters by query', () => {
    const catalog = buildModelCatalog(SAMPLE_PROVIDERS, ['anthropic/claude-sonnet-4-5', 'openai/gpt-4o']);
    expect(catalog.readyGroups.map((g) => g.provider.id)).toEqual(['deepseek', 'anthropic']);
    expect(catalog.unconfiguredGroups.map((g) => g.provider.id)).toEqual(['openai']);
    // Only configured pinned models appear in pinned section
    expect(catalog.pinned.map((e) => e.meta.key)).toEqual(['anthropic/claude-sonnet-4-5']);
    expect(catalog.flatSelectable[0]?.meta.key).toBe('anthropic/claude-sonnet-4-5');
    expect(catalog.readyModelsCount).toBe(4);
    expect(catalog.totalModels).toBe(6);

    const reasoningOnly = buildModelCatalog(SAMPLE_PROVIDERS, [], 'reasoning');
    expect(reasoningOnly.flatSelectable.map((e) => e.meta.key)).toEqual(['deepseek/deepseek-reasoner']);
    expect(matchesModelQuery(modelMetaOf('deepseek', 'deepseek-reasoner'), 'DeepSeek', 'deep math')).toBe(true);
  });

  it('exposes the 5-stop reasoning effort scale and validates stored values', () => {
    expect(MODEL_EFFORT_LEVELS).toEqual(['minimal', 'low', 'medium', 'high', 'max']);
    expect(MODEL_EFFORT_LABEL.max).toBe('Max');
    expect(isModelEffort('high')).toBe(true);
    expect(isModelEffort('turbo')).toBe(false);
  });
});
