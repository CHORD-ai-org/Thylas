/**
 * Shared contract for live external integrations (starting with Google Calendar,
 * read-only MVP). Tokens never cross this boundary — only connection metadata,
 * scopes, activity entries, and normalized resource snapshots leave the server.
 */

export const INTEGRATIONS_PATH = '/api/integrations';
export const GCAL_APP_ID = 'app-gcal';

export const GCAL_STATUS_PATH = `${INTEGRATIONS_PATH}/providers/google-calendar/status`;
export const GCAL_OAUTH_START_PATH = `${INTEGRATIONS_PATH}/oauth/google/start`;
export const GCAL_OAUTH_CALLBACK_PATH = `${INTEGRATIONS_PATH}/oauth/google/callback`;

/** Minimal read-only scopes requested for the Google Calendar MVP. */
export const GCAL_READONLY_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'openid',
  'email',
] as const;

export type LiveIntegrationStatus = 'connected' | 'expired' | 'revoked' | 'error';

export type IntegrationActivity = {
  at: string;
  text: string;
};

/** Safe public representation of a live integration (never includes tokens). */
export type LiveIntegration = {
  id: string;
  appId: string;
  account: string;
  scope: 'personal' | 'org';
  owner: string;
  status: LiveIntegrationStatus;
  statusDetail?: string;
  /** Catalog scope ids (e.g. `events-read`). */
  granted: string[];
  /** Exact OAuth scopes returned by the provider. */
  rawScopes: string[];
  connectedAt: string;
  lastAccessedAt?: string;
  activity: IntegrationActivity[];
};

export type GoogleCalendarConfigStatus = {
  configured: boolean;
  missing: string[];
  redirectUri: string;
  scopes: readonly string[];
  readOnly: true;
};

export type CalendarSummary = {
  id: string;
  summary: string;
  description?: string;
  primary: boolean;
  timeZone?: string;
  backgroundColor?: string;
  accessRole: string;
};

export type CalendarEventItem = {
  id: string;
  calendarId: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  allDay: boolean;
  status: 'confirmed' | 'tentative' | 'cancelled';
  htmlLink?: string;
  hangoutLink?: string;
  organizer?: string;
  attendeesCount: number;
};

export type CalendarRangePreset = 'today' | '7d' | '30d';

export type IntegrationErrorKind =
  | 'unauthorized'
  | 'not_configured'
  | 'not_found'
  | 'revoked'
  | 'contract'
  | 'upstream';

export type IntegrationErrorBody = {
  ok: false;
  error: {
    kind: IntegrationErrorKind;
    message: string;
    retryable: boolean;
  };
};

export function integrationFailure(
  kind: IntegrationErrorKind,
  message: string,
  retryable = false,
): IntegrationErrorBody {
  return { ok: false, error: { kind, message, retryable } };
}

export function statusForIntegrationError(kind: IntegrationErrorKind): number {
  switch (kind) {
    case 'unauthorized':
      return 401;
    case 'not_configured':
      return 503;
    case 'not_found':
      return 404;
    case 'revoked':
      return 401;
    case 'contract':
      return 400;
    case 'upstream':
      return 502;
  }
}

export function isLiveIntegrationId(id: string | undefined): boolean {
  return typeof id === 'string' && id.startsWith('live-');
}
