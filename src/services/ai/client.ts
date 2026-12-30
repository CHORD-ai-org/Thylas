import {
  AI_CONFIG_PATH,
  AI_MAX_PROMPT,
  AI_PATH,
  AI_STATUS_PATH,
  AI_TEST_PATH,
  failure,
  isAiStatusBody,
  isAiTestResult,
  type AiProviderConfigPatch,
  type AiSelection,
  type AiStatusBody,
  type AiTestResult,
} from '../../lib/ai';
import { toAnswer } from './map';
import type { AskResult } from './types';

/**
 * Asks whether the endpoint is configured, so the send control can be disabled
 * before a click instead of apologising after one.
 *
 * `null` means "could not tell" — a static host with no middleware, an offline
 * machine. That case deliberately leaves the control enabled: a request that
 * fails with `network` is a better experience than a button that can never be
 * pressed for a reason the reader cannot see.
 */
export async function probe(): Promise<AiStatusBody | null> {
  try {
    const res = await fetch(AI_STATUS_PATH, { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    return isAiStatusBody(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * The client half of `POST /api/ai` (D-006). It sends a prompt and returns a
 * typed result; it never reads a key, never sees an upstream URL, and never
 * throws — every failure is a value the UI can render with a retry decision.
 */
export async function ask(
  prompt: string,
  signal?: AbortSignal,
  selection?: AiSelection | null,
  effort?: string,
): Promise<AskResult> {
  /* Refused here rather than at the server so the reader is not charged a round
     trip for a request that cannot succeed. The same numbers, one message. */
  if (prompt.trim().length > AI_MAX_PROMPT) {
    return {
      ok: false,
      error: failure(
        'contract',
        `The question is ${prompt.trim().length} characters; the limit is ${AI_MAX_PROMPT}.`,
      ),
    };
  }

  let res: Response;
  try {
    res = await fetch(AI_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt,
        ...(selection ? { provider: selection.provider, model: selection.model } : {}),
        ...(effort ? { effort } : {}),
      }),
      signal,
    });
  } catch {
    /* fetch rejects for an aborted request as well as for an unreachable host;
       the caller that aborted does not need a message, so it is not distinguished. */
    return {
      ok: false,
      error: failure('network', 'The endpoint did not answer. Is the dev server running?', true),
    };
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return {
      ok: false,
      error: res.ok
        ? failure('contract', 'The endpoint answered with something that is not JSON.')
        : failure('upstream', `The endpoint answered ${res.status} without a typed body.`, true),
    };
  }

  return toAnswer(body);
}

export type ConfigMutationResult =
  | { ok: true; status: AiStatusBody }
  | { ok: false; message: string };

async function readConfigMutation(res: Response): Promise<ConfigMutationResult> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    return { ok: false, message: `Server answered ${res.status} without JSON.` };
  }
  if (!res.ok) {
    const msg =
      body && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string'
        ? (body as { message: string }).message
        : `Server answered ${res.status}.`;
    return { ok: false, message: msg };
  }
  if (!isAiStatusBody(body)) {
    return { ok: false, message: 'Server returned an unexpected AI status payload.' };
  }
  return { ok: true, status: body };
}

export async function saveProviderConfig(
  patch: AiProviderConfigPatch,
): Promise<ConfigMutationResult> {
  try {
    const res = await fetch(AI_CONFIG_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return await readConfigMutation(res);
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function resetProviderConfig(provider: string): Promise<ConfigMutationResult> {
  try {
    const res = await fetch(AI_CONFIG_PATH, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    return await readConfigMutation(res);
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function setServerDefaultModel(
  selection: AiSelection,
): Promise<ConfigMutationResult> {
  try {
    const res = await fetch(AI_CONFIG_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'set_default',
        provider: selection.provider,
        defaultModel: selection.model,
      }),
    });
    return await readConfigMutation(res);
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export type ProviderTestRequest = {
  provider: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
};

export async function testProviderConnection(
  req: ProviderTestRequest,
): Promise<AiTestResult> {
  try {
    const res = await fetch(AI_TEST_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
    });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      return {
        ok: false,
        provider: req.provider,
        model: req.model ?? '',
        kind: 'upstream',
        message: `Server answered ${res.status} without JSON.`,
        ms: 0,
      };
    }
    if (isAiTestResult(body)) return body;
    const msg =
      body && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string'
        ? (body as { message: string }).message
        : `Server answered ${res.status}.`;
    return {
      ok: false,
      provider: req.provider,
      model: req.model ?? '',
      kind: res.status === 400 ? 'contract' : 'upstream',
      message: msg,
      ms: 0,
    };
  } catch {
    return {
      ok: false,
      provider: req.provider,
      model: req.model ?? '',
      kind: 'network',
      message: 'Could not reach the local server. Is npm run dev running?',
      ms: 0,
    };
  }
}
