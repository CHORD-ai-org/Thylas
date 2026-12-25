/// <reference types="node" />
/**
 * Layer 2 Coworker Avatar AI Generation Pipeline (v3.0).
 *
 * Pluggable adapter:
 * - Gemini Image API (`GEMINI_API_KEY`) — default `imagen-3.0-generate-002`
 * - OpenAI-compatible `/v1/images/generations` (`OPENAI_API_KEY` + optional
 *   `AVATAR_IMAGE_BASE_URL` / `AVATAR_IMAGE_MODEL`, default `gpt-image-1`)
 *
 * Never fabricates images when unconfigured; returns honest `not_configured`
 * so the client falls back cleanly to Layer 1 Parametric Editorial Vector.
 */
import {
  AVATAR_AI_STYLES,
  compileAvatarPrompt,
  type AvatarAiStyle,
  type AvatarHue,
} from '../../src/lib/coworker-avatar.ts';
import type { ServerConfig } from '../config.ts';

export type AvatarImageProviderId = 'gemini' | 'openai';

export type AvatarPipelineStatus = {
  configured: boolean;
  provider: AvatarImageProviderId | null;
  model: string | null;
  styles: readonly AvatarAiStyle[];
};

export type GenerateAvatarInput = {
  name: string;
  role?: string;
  description?: string;
  style?: AvatarAiStyle;
  hue?: AvatarHue;
  color?: string;
  count?: number;
};

export type GenerateAvatarResult =
  | {
      ok: true;
      provider: AvatarImageProviderId;
      prompt: string;
      candidates: string[];
    }
  | {
      ok: false;
      kind: 'not_configured' | 'upstream';
      message: string;
    };

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

const DEFAULT_GEMINI_IMAGE_MODEL = 'imagen-3.0-generate-002';
const DEFAULT_OPENAI_IMAGE_MODEL = 'gpt-image-1';
const IMAGE_TIMEOUT_MS = 28_000;

export function resolveAvatarPipelineStatus(config: ServerConfig): AvatarPipelineStatus {
  const geminiKey = (config.geminiApiKey ?? '').trim();
  if (geminiKey) {
    return {
      configured: true,
      provider: 'gemini',
      model: config.avatarImageModel || DEFAULT_GEMINI_IMAGE_MODEL,
      styles: AVATAR_AI_STYLES,
    };
  }
  const openai = config.providers.find((p) => p.id === 'openai');
  if (openai && openai.apiKey) {
    return {
      configured: true,
      provider: 'openai',
      model: config.avatarImageModel || DEFAULT_OPENAI_IMAGE_MODEL,
      styles: AVATAR_AI_STYLES,
    };
  }
  return {
    configured: false,
    provider: null,
    model: null,
    styles: AVATAR_AI_STYLES,
  };
}

export async function generateAvatarCandidates(
  config: ServerConfig,
  input: GenerateAvatarInput,
  fetchImpl: FetchLike = fetch,
): Promise<GenerateAvatarResult> {
  const status = resolveAvatarPipelineStatus(config);
  if (!status.configured || !status.provider || !status.model) {
    return {
      ok: false,
      kind: 'not_configured',
      message:
        'No image generation key configured on server. Add GEMINI_API_KEY or OPENAI_API_KEY in .env.local to enable AI portraits (Parametric Vector avatars remain instant).',
    };
  }

  const count = Math.min(3, Math.max(1, Math.floor(input.count ?? 3)));
  const prompt = compileAvatarPrompt({
    name: input.name,
    role: input.role,
    description: input.description,
    style: input.style,
    hue: input.hue,
    color: input.color,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);

  try {
    if (status.provider === 'gemini') {
      const apiKey = (config.geminiApiKey ?? '').trim();
      const base = (config.avatarImageBaseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
      const url = `${base}/models/${encodeURIComponent(status.model)}:predict`;
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: count, aspectRatio: '1:1' },
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        return {
          ok: false,
          kind: 'upstream',
          message: `Gemini image endpoint returned HTTP ${response.status}.`,
        };
      }
      const data = (await response.json()) as {
        predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
      };
      const candidates = (data.predictions ?? [])
        .filter((p) => typeof p.bytesBase64Encoded === 'string' && p.bytesBase64Encoded.length > 0)
        .map((p) => {
          const mime = p.mimeType === 'image/jpeg' || p.mimeType === 'image/webp' ? p.mimeType : 'image/png';
          return `data:${mime};base64,${p.bytesBase64Encoded}`;
        });
      if (candidates.length === 0) {
        return { ok: false, kind: 'upstream', message: 'Image provider returned no candidates.' };
      }
      return { ok: true, provider: 'gemini', prompt, candidates };
    }

    // OpenAI-compatible /v1/images/generations
    const openai = config.providers.find((p) => p.id === 'openai');
    const apiKey = openai?.apiKey ?? '';
    const base = (config.avatarImageBaseUrl || openai?.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const response = await fetchImpl(`${base}/images/generations`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: status.model,
        prompt,
        n: count,
        size: '512x512',
        response_format: 'b64_json',
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        kind: 'upstream',
        message: `Image endpoint returned HTTP ${response.status}.`,
      };
    }
    const data = (await response.json()) as { data?: Array<{ b64_json?: string }> };
    const candidates = (data.data ?? [])
      .filter((item) => typeof item.b64_json === 'string' && item.b64_json.length > 0)
      .map((item) => `data:image/png;base64,${item.b64_json}`);
    if (candidates.length === 0) {
      return { ok: false, kind: 'upstream', message: 'Image provider returned no candidates.' };
    }
    return { ok: true, provider: 'openai', prompt, candidates };
  } catch (err) {
    return {
      ok: false,
      kind: 'upstream',
      message: err instanceof Error && err.name === 'AbortError'
        ? 'Avatar generation timed out.'
        : 'Avatar generation request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}
