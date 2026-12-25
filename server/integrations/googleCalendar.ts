/// <reference types="node" />
/**
 * Google OAuth 2.0 + Google Calendar REST API v3 read-only client.
 *
 * Zero external SDK dependencies — uses Node's native `fetch` with an
 * injectable `FetchLike` seam so every branch is unit-tested offline.
 */
import {
  GCAL_READONLY_OAUTH_SCOPES,
  type CalendarEventItem,
  type CalendarSummary,
} from '../../src/lib/integrations.ts';
import type { OAuthTokenSet } from './store.ts';

export type FetchLike = typeof fetch;

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';

export class GoogleOAuthError extends Error {
  readonly code: 'revoked' | 'upstream';
  readonly httpStatus: number;

  constructor(code: 'revoked' | 'upstream', message: string, httpStatus = 502) {
    super(message);
    this.name = 'GoogleOAuthError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GCAL_READONLY_OAUTH_SCOPES.join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (params.loginHint) url.searchParams.set('login_hint', params.loginHint);
  return url.toString();
}

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

export async function exchangeGoogleCode(
  params: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    code: string;
    codeVerifier: string;
  },
  fetcher: FetchLike = fetch,
  nowMs = Date.now(),
): Promise<OAuthTokenSet> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
    code_verifier: params.codeVerifier,
  });

  const res = await fetcher(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok || !json.access_token) {
    const desc = json.error_description || json.error || `Google token exchange failed (${res.status})`;
    throw new GoogleOAuthError(json.error === 'invalid_grant' ? 'revoked' : 'upstream', desc, res.status);
  }
  const expiresIn = typeof json.expires_in === 'number' && json.expires_in > 0 ? json.expires_in : 3600;
  return {
    accessToken: json.access_token,
    ...(json.refresh_token ? { refreshToken: json.refresh_token } : {}),
    expiresAt: nowMs + expiresIn * 1000,
    tokenType: json.token_type || 'Bearer',
    scope: json.scope || GCAL_READONLY_OAUTH_SCOPES.join(' '),
  };
}

export async function refreshGoogleToken(
  params: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  },
  fetcher: FetchLike = fetch,
  nowMs = Date.now(),
): Promise<OAuthTokenSet> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
  });

  const res = await fetcher(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok || !json.access_token) {
    const revoked = json.error === 'invalid_grant' || res.status === 400 || res.status === 401;
    const desc =
      json.error === 'invalid_grant'
        ? 'Google authorization was revoked or expired. Reauthorize to reconnect.'
        : json.error_description || json.error || `Token refresh failed (${res.status})`;
    throw new GoogleOAuthError(revoked ? 'revoked' : 'upstream', desc, res.status);
  }
  const expiresIn = typeof json.expires_in === 'number' && json.expires_in > 0 ? json.expires_in : 3600;
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? params.refreshToken,
    expiresAt: nowMs + expiresIn * 1000,
    tokenType: json.token_type || 'Bearer',
    scope: json.scope || GCAL_READONLY_OAUTH_SCOPES.join(' '),
  };
}

export async function revokeGoogleToken(token: string, fetcher: FetchLike = fetch): Promise<boolean> {
  try {
    const body = new URLSearchParams({ token });
    const res = await fetcher(GOOGLE_REVOKE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchGoogleUserEmail(
  accessToken: string,
  fetcher: FetchLike = fetch,
): Promise<{ email: string; name?: string }> {
  const res = await fetcher(GOOGLE_USERINFO_ENDPOINT, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new GoogleOAuthError(
      res.status === 401 ? 'revoked' : 'upstream',
      `Could not read Google account identity (${res.status}).`,
      res.status,
    );
  }
  const json = (await res.json()) as { email?: string; name?: string };
  if (!json.email) {
    throw new GoogleOAuthError('upstream', 'Google userinfo response omitted email address.', 502);
  }
  return { email: json.email, ...(json.name ? { name: json.name } : {}) };
}

type RawCalendarListItem = {
  id?: string;
  summary?: string;
  summaryOverride?: string;
  description?: string;
  primary?: boolean;
  timeZone?: string;
  backgroundColor?: string;
  accessRole?: string;
  deleted?: boolean;
};

export async function listGoogleCalendars(
  accessToken: string,
  opts: { maxResults?: number } = {},
  fetcher: FetchLike = fetch,
): Promise<CalendarSummary[]> {
  const url = new URL(`${GOOGLE_CALENDAR_API}/users/me/calendarList`);
  url.searchParams.set('showHidden', 'false');
  url.searchParams.set('maxResults', String(opts.maxResults ?? 50));

  const res = await fetcher(url.toString(), {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GoogleOAuthError(
      'revoked',
      'Google Calendar access was denied or expired. Reauthorize to continue.',
      res.status,
    );
  }
  if (!res.ok) {
    throw new GoogleOAuthError('upstream', `Google Calendar list failed (${res.status}).`, res.status);
  }
  const json = (await res.json()) as { items?: RawCalendarListItem[] };
  const items = Array.isArray(json.items) ? json.items : [];
  return items
    .filter((c) => !c.deleted && typeof c.id === 'string')
    .map((c) => ({
      id: c.id!,
      summary: c.summaryOverride || c.summary || c.id!,
      ...(c.description ? { description: c.description } : {}),
      primary: Boolean(c.primary),
      ...(c.timeZone ? { timeZone: c.timeZone } : {}),
      ...(c.backgroundColor ? { backgroundColor: c.backgroundColor } : {}),
      accessRole: c.accessRole || 'reader',
    }))
    .sort((a, b) => (a.primary === b.primary ? a.summary.localeCompare(b.summary) : a.primary ? -1 : 1));
}

type RawGoogleEvent = {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  organizer?: { displayName?: string; email?: string };
  attendees?: unknown[];
};

export function normalizeGoogleEvent(raw: RawGoogleEvent, calendarId: string): CalendarEventItem | null {
  if (!raw.id) return null;
  const allDay = Boolean(raw.start?.date && !raw.start?.dateTime);
  const start = raw.start?.dateTime || raw.start?.date || '';
  const end = raw.end?.dateTime || raw.end?.date || start;
  if (!start) return null;
  const status: CalendarEventItem['status'] =
    raw.status === 'tentative' || raw.status === 'cancelled' ? raw.status : 'confirmed';
  return {
    id: raw.id,
    calendarId,
    summary: raw.summary?.trim() || '(Untitled event)',
    ...(raw.description ? { description: raw.description } : {}),
    ...(raw.location ? { location: raw.location } : {}),
    start,
    end,
    allDay,
    status,
    ...(raw.htmlLink ? { htmlLink: raw.htmlLink } : {}),
    ...(raw.hangoutLink ? { hangoutLink: raw.hangoutLink } : {}),
    ...(raw.organizer?.displayName || raw.organizer?.email
      ? { organizer: raw.organizer.displayName || raw.organizer.email }
      : {}),
    attendeesCount: Array.isArray(raw.attendees) ? raw.attendees.length : 0,
  };
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  params: {
    calendarId: string;
    timeMin: string;
    timeMax: string;
    query?: string;
    maxResults?: number;
  },
  fetcher: FetchLike = fetch,
): Promise<CalendarEventItem[]> {
  const calId = encodeURIComponent(params.calendarId || 'primary');
  const url = new URL(`${GOOGLE_CALENDAR_API}/calendars/${calId}/events`);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('timeMin', params.timeMin);
  url.searchParams.set('timeMax', params.timeMax);
  url.searchParams.set('maxResults', String(Math.min(100, Math.max(1, params.maxResults ?? 40))));
  if (params.query?.trim()) url.searchParams.set('q', params.query.trim());

  const res = await fetcher(url.toString(), {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GoogleOAuthError(
      'revoked',
      'Google Calendar access was denied or expired. Reauthorize to continue.',
      res.status,
    );
  }
  if (!res.ok) {
    throw new GoogleOAuthError('upstream', `Google Calendar events request failed (${res.status}).`, res.status);
  }
  const json = (await res.json()) as { items?: RawGoogleEvent[] };
  const items = Array.isArray(json.items) ? json.items : [];
  return items
    .map((item) => normalizeGoogleEvent(item, params.calendarId || 'primary'))
    .filter((item): item is CalendarEventItem => item !== null && item.status !== 'cancelled');
}
