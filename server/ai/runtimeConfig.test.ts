/// <reference types="node" />
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isValidBaseUrl, maskApiKey, readConfig } from '../config.ts';
import { buildOpenAiRequest } from './providers/openai-compatible.ts';
import { providerSummaries } from './providers/catalog.ts';
import { createRuntimeAiStore, mergeRuntimeConfig, sanitizeModelList } from './runtimeConfig.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'thylas-ai-cfg-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('maskApiKey & URL validation', () => {
  it('masks long and short API keys without exposing secrets', () => {
    expect(maskApiKey('')).toBe('');
    expect(maskApiKey('short')).toBe('••••••••');
    expect(maskApiKey('sk-1234567890abcdef')).toBe('sk-…cdef');
    expect(maskApiKey('sk-ant-1234567890wxyz')).toBe('sk-ant-…wxyz');
    expect(maskApiKey('AIzaSyExampleKey123456')).toBe('AIza…3456');
  });

  it('allows https and loopback http base URLs, rejecting plain remote http', () => {
    expect(isValidBaseUrl('')).toBe(true);
    expect(isValidBaseUrl('https://api.openai.com/v1')).toBe(true);
    expect(isValidBaseUrl('http://localhost:11434/v1')).toBe(true);
    expect(isValidBaseUrl('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isValidBaseUrl('http://evil.example.test/v1')).toBe(false);
    expect(isValidBaseUrl('ftp://api.example.test')).toBe(false);
    expect(isValidBaseUrl('not-a-url')).toBe(false);
  });

  it('deduplicates and sanitizes custom model lists', () => {
    expect(sanitizeModelList([' gpt-4.1 ', '', 'bad model', 'gpt-4.1', 'o3'])).toEqual([
      'gpt-4.1',
      'o3',
    ]);
  });
});

describe('mergeRuntimeConfig', () => {
  it('overrides env keys, allows explicit clearing, and tracks safe source metadata', () => {
    const base = readConfig({ DEEPSEEK_API_KEY: 'sk-env-secret-1234' });
    const merged = mergeRuntimeConfig(base, {
      providers: {
        deepseek: { apiKey: '' },
        gemini: {
          apiKey: 'AIzaSyRuntimeSecret9999',
          models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
          defaultModel: 'gemini-2.5-pro',
        },
      },
    });

    expect(merged.config.apiKey).toBe('');
    expect(merged.config.defaultProvider).toBe('gemini');
    expect(merged.config.defaultModel).toBe('gemini-2.5-pro');
    expect(merged.meta.deepseek.source).toBe('none');
    expect(merged.meta.gemini.source).toBe('runtime');
    expect(merged.meta.gemini.keyHint).toBe('AIza…9999');

    const summaries = providerSummaries(merged.config, merged.meta);
    expect(JSON.stringify(summaries)).not.toContain('sk-env-secret-1234');
    expect(JSON.stringify(summaries)).not.toContain('AIzaSyRuntimeSecret9999');
  });

  it('rejects unsafe runtime base URL overrides and falls back to official default', () => {
    const base = readConfig({ OPENAI_API_KEY: 'sk-openai-123456' });
    const merged = mergeRuntimeConfig(base, {
      providers: {
        openai: { baseUrl: 'http://evil.example.test/v1' },
      },
    });
    const openai = merged.config.providers.find((p) => p.id === 'openai');
    expect(openai?.baseUrl).toBe('https://api.openai.com/v1');
  });
});

describe('createRuntimeAiStore (encrypted persistence)', () => {
  it('encrypts API keys at rest and reloads them cleanly across store instances', () => {
    const dir = makeTempDir();
    const base = readConfig({ DEEPSEEK_API_KEY: 'sk-env-keep-1111' });
    const store1 = createRuntimeAiStore(base, dir);

    store1.updateProvider('openai', {
      apiKey: 'sk-live-super-secret-8888',
      baseUrl: 'https://proxy.example.test/v1',
      models: ['gpt-4.1', 'o4-mini'],
      defaultModel: 'gpt-4.1',
    });
    store1.setDefault('openai', 'o4-mini');

    const rawFile = readFileSync(join(dir, 'config.json'), 'utf8');
    expect(rawFile).not.toContain('sk-live-super-secret-8888');
    expect(rawFile).toContain('aes-256-gcm');

    const store2 = createRuntimeAiStore(base, dir);
    const effective = store2.getEffective();
    expect(effective.config.defaultProvider).toBe('openai');
    expect(effective.config.defaultModel).toBe('o4-mini');
    expect(effective.config.providers.find((p) => p.id === 'openai')?.apiKey).toBe(
      'sk-live-super-secret-8888',
    );
    expect(effective.meta.openai.keyHint).toBe('sk-…8888');

    const afterClear = store2.clearProvider('openai');
    expect(afterClear.config.providers.find((p) => p.id === 'openai')?.apiKey).toBe('');
    expect(afterClear.config.defaultProvider).toBe('deepseek');
  });
});

describe('buildOpenAiRequest effort & maxTokens forwarding', () => {
  it('sends reasoning_effort and max_completion_tokens only on OpenAI o-series models', () => {
    const c = readConfig({ OPENAI_API_KEY: 'sk-o', DEEPSEEK_API_KEY: 'sk-d' });
    const openai = c.providers.find((p) => p.id === 'openai')!;
    const deepseek = c.providers.find((p) => p.id === 'deepseek')!;

    const o3Req = JSON.parse(
      buildOpenAiRequest(openai, 'o3-mini', [{ role: 'user', content: 'hi' }], false, {
        effort: 'max',
        maxTokens: 16,
      }).body,
    );
    expect(o3Req.reasoning_effort).toBe('high');
    expect(o3Req.max_completion_tokens).toBe(16);
    expect(o3Req.max_tokens).toBeUndefined();

    const dsReq = JSON.parse(
      buildOpenAiRequest(deepseek, 'deepseek-chat', [{ role: 'user', content: 'hi' }], false, {
        effort: 'max',
        maxTokens: 16,
      }).body,
    );
    expect(dsReq.reasoning_effort).toBeUndefined();
    expect(dsReq.max_tokens).toBe(16);
  });
});
