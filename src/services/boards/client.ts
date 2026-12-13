/** Board API client. Small on purpose: three calls, no cache, no retry loop —
    the sync hook owns retries so one place decides what "saved" means. */
import { BOARDS_PATH } from '../../lib/boards.ts';

export type BoardApiResult<T> =
  | { ok: true; body: T }
  | { ok: false; kind: 'conflict' | 'offline' | 'server'; message: string; version?: number; scene?: unknown };

async function call<T>(method: string, path: string, body?: unknown): Promise<BoardApiResult<T>> {
  try {
    const res = await fetch(`${BOARDS_PATH}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const parsed = (await res.json().catch(() => null)) as
      | { ok?: boolean; error?: { message?: string }; version?: number; scene?: unknown }
      | null;
    if (res.status === 409) {
      return {
        ok: false,
        kind: 'conflict',
        message: parsed?.error?.message ?? 'This board was changed elsewhere.',
        version: parsed?.version,
        scene: parsed?.scene,
      };
    }
    if (!res.ok || !parsed?.ok) {
      return { ok: false, kind: 'server', message: parsed?.error?.message ?? `HTTP ${res.status}` };
    }
    return { ok: true, body: parsed as T };
  } catch (error) {
    return { ok: false, kind: 'offline', message: error instanceof Error ? error.message : 'Network error' };
  }
}

export function getBoard(id: string) {
  return call<{ board: { version: number }; scene: unknown }>('GET', `/${encodeURIComponent(id)}`);
}

export function putBoard(id: string, scene: unknown, baseVersion: number) {
  return call<{ version: number }>('PUT', `/${encodeURIComponent(id)}`, { scene, baseVersion });
}
