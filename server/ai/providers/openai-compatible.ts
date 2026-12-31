/**
 * The OpenAI-shaped adapter: DeepSeek, OpenAI, OpenRouter and Kimi all speak
 * `POST {base}/chat/completions` with a bearer key and stream in
 * `choices[].delta.content`.
 *
 * Nothing here re-frames the stream. For these providers the upstream bytes
 * reach the browser unchanged (D-051) — the fast path stays a pipe.
 */
import type { ProviderConfig } from '../../config.ts';
import type { ChatMessage, UpstreamRequest } from './types.ts';

export type OpenAiRequestOptions = {
  maxTokens?: number;
  effort?: string;
};

function mapReasoningEffort(model: string, effort: string | undefined): 'low' | 'medium' | 'high' | null {
  if (!effort) return null;
  const low = model.toLowerCase();
  /* Only attach reasoning_effort on models known to accept OpenAI's parameter
     so DeepSeek, Kimi, and legacy chat models never fail with 400. */
  if (!/(^|\/)(o[134](-|$)|gpt-5|gpt-6)/.test(low)) return null;
  if (effort === 'minimal' || effort === 'low') return 'low';
  if (effort === 'medium') return 'medium';
  if (effort === 'high' || effort === 'max') return 'high';
  return null;
}

export function buildOpenAiRequest(
  provider: ProviderConfig,
  model: string,
  messages: ChatMessage[],
  stream: boolean,
  options?: OpenAiRequestOptions,
): UpstreamRequest {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    authorization: `Bearer ${provider.apiKey}`,
  };
  if (stream) headers.accept = 'text/event-stream';
  /* OpenRouter asks for attribution on some routes; both are optional. */
  if (provider.referer) headers['HTTP-Referer'] = provider.referer;
  if (provider.title) headers['X-OpenRouter-Title'] = provider.title;

  const payload: Record<string, unknown> = { model, messages, stream };
  const maxTokens = options?.maxTokens ?? (provider.maxTokens > 0 ? provider.maxTokens : 0);
  if (maxTokens > 0) {
    /* OpenAI o-series models require max_completion_tokens rather than max_tokens. */
    if (provider.id === 'openai' && /(^|\/)o[134](-|$)/.test(model.toLowerCase())) {
      payload.max_completion_tokens = maxTokens;
    } else {
      payload.max_tokens = maxTokens;
    }
  }
  const reasoningEffort = mapReasoningEffort(model, options?.effort);
  if (reasoningEffort) payload.reasoning_effort = reasoningEffort;

  return {
    url: `${provider.baseUrl}/chat/completions`,
    headers,
    body: JSON.stringify(payload),
  };
}
