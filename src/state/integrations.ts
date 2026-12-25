/**
 * Client-side live integrations store (M2).
 *
 * Talks to `/api/integrations/*` for real OAuth connections (starting with
 * Google Calendar). Kept cleanly separate from authored sample integrations in
 * `state/connect.ts` so live connections and sample connections never disguise
 * one another.
 */
import { useEffect, useSyncExternalStore } from 'react';
import {
  GCAL_STATUS_PATH,
  INTEGRATIONS_PATH,
  type CalendarEventItem,
  type CalendarRangePreset,
  type CalendarSummary,
  type GoogleCalendarConfigStatus,
  type LiveIntegration,
} from '../lib/integrations';

type LiveState = {
  loaded: boolean;
  loading: boolean;
  items: LiveIntegration[];
  error: string | null;
};

let snapshot: LiveState = {
  loaded: false,
  loading: false,
  items: [],
  error: null,
};

const listeners = new Set<() => void>();

function emit(next: LiveState): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): LiveState => snapshot;

async function readJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function refreshLiveIntegrations(): Promise<LiveIntegration[]> {
  emit({ ...snapshot, loading: true, error: null });
  try {
    const res = await fetch(INTEGRATIONS_PATH, { credentials: 'include' });
    const body = await readJsonSafe<{
      ok?: boolean;
      integrations?: LiveIntegration[];
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !Array.isArray(body.integrations)) {
      const msg = body?.error?.message ?? `Could not load live integrations (${res.status}).`;
      emit({ loaded: true, loading: false, items: snapshot.items, error: msg });
      return snapshot.items;
    }
    emit({ loaded: true, loading: false, items: body.integrations, error: null });
    return body.integrations;
  } catch {
    emit({
      loaded: true,
      loading: false,
      items: snapshot.items,
      error: 'Integration service unreachable.',
    });
    return snapshot.items;
  }
}

export function upsertLocalLiveIntegration(item: LiveIntegration): void {
  const next = [item, ...snapshot.items.filter((x) => x.id !== item.id)];
  emit({ ...snapshot, loaded: true, items: next });
}

export function useLiveIntegrations(): LiveState {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (!state.loaded && !state.loading) {
      void refreshLiveIntegrations();
    }
  }, [state.loaded, state.loading]);
  return state;
}

export async function fetchGoogleCalendarStatus(): Promise<
  { ok: true; status: GoogleCalendarConfigStatus } | { ok: false; message: string }
> {
  try {
    const res = await fetch(GCAL_STATUS_PATH, { credentials: 'include' });
    const body = await readJsonSafe<{
      ok?: boolean;
      status?: GoogleCalendarConfigStatus;
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !body.status) {
      return {
        ok: false,
        message: body?.error?.message ?? `Status check failed (${res.status}).`,
      };
    }
    return { ok: true, status: body.status };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function fetchLiveIntegrationById(
  id: string,
): Promise<{ ok: true; integration: LiveIntegration } | { ok: false; message: string }> {
  try {
    const res = await fetch(`${INTEGRATIONS_PATH}/${encodeURIComponent(id)}`, {
      credentials: 'include',
    });
    const body = await readJsonSafe<{
      ok?: boolean;
      integration?: LiveIntegration;
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !body.integration) {
      return { ok: false, message: body?.error?.message ?? 'Connection not found.' };
    }
    upsertLocalLiveIntegration(body.integration);
    return { ok: true, integration: body.integration };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function disconnectLiveIntegration(
  id: string,
): Promise<{ ok: true; revokedUpstream: boolean } | { ok: false; message: string }> {
  try {
    const res = await fetch(`${INTEGRATIONS_PATH}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const body = await readJsonSafe<{
      ok?: boolean;
      revokedUpstream?: boolean;
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok) {
      return { ok: false, message: body?.error?.message ?? 'Could not disconnect.' };
    }
    emit({
      ...snapshot,
      items: snapshot.items.filter((i) => i.id !== id),
    });
    return { ok: true, revokedUpstream: Boolean(body.revokedUpstream) };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function probeLiveIntegration(
  id: string,
): Promise<
  { ok: true; integration: LiveIntegration; calendarsCount: number } | { ok: false; message: string }
> {
  try {
    const res = await fetch(`${INTEGRATIONS_PATH}/${encodeURIComponent(id)}/probe`, {
      method: 'POST',
      credentials: 'include',
    });
    const body = await readJsonSafe<{
      ok?: boolean;
      integration?: LiveIntegration;
      calendarsCount?: number;
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !body.integration) {
      void refreshLiveIntegrations();
      return { ok: false, message: body?.error?.message ?? 'Connection check failed.' };
    }
    upsertLocalLiveIntegration(body.integration);
    return { ok: true, integration: body.integration, calendarsCount: body.calendarsCount ?? 0 };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function fetchLiveCalendars(
  id: string,
): Promise<{ ok: true; calendars: CalendarSummary[] } | { ok: false; message: string }> {
  try {
    const res = await fetch(`${INTEGRATIONS_PATH}/${encodeURIComponent(id)}/calendars`, {
      credentials: 'include',
    });
    const body = await readJsonSafe<{
      ok?: boolean;
      calendars?: CalendarSummary[];
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !Array.isArray(body.calendars)) {
      return { ok: false, message: body?.error?.message ?? 'Failed to load calendars.' };
    }
    return { ok: true, calendars: body.calendars };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}

export async function fetchLiveCalendarEvents(
  id: string,
  opts: { calendarId?: string; range?: CalendarRangePreset; q?: string } = {},
): Promise<
  { ok: true; events: CalendarEventItem[]; integration?: LiveIntegration } | { ok: false; message: string }
> {
  try {
    const params = new URLSearchParams();
    if (opts.calendarId) params.set('calendarId', opts.calendarId);
    if (opts.range) params.set('range', opts.range);
    if (opts.q?.trim()) params.set('q', opts.q.trim());
    const qs = params.toString();
    const res = await fetch(
      `${INTEGRATIONS_PATH}/${encodeURIComponent(id)}/events${qs ? `?${qs}` : ''}`,
      { credentials: 'include' },
    );
    const body = await readJsonSafe<{
      ok?: boolean;
      events?: CalendarEventItem[];
      integration?: LiveIntegration;
      error?: { message?: string };
    }>(res);
    if (!res.ok || !body?.ok || !Array.isArray(body.events)) {
      return { ok: false, message: body?.error?.message ?? 'Failed to load calendar events.' };
    }
    if (body.integration) upsertLocalLiveIntegration(body.integration);
    return { ok: true, events: body.events, integration: body.integration };
  } catch {
    return { ok: false, message: 'Could not reach the local server.' };
  }
}
