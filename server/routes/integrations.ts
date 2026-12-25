/// <reference types="node" />
/**
 * Live Integrations API (M0–M2, starting with Google Calendar read-only).
 *
 * Endpoints:
 *   GET    /api/integrations/providers/google-calendar/status
 *   GET    /api/integrations/oauth/google/start
 *   GET    /api/integrations/oauth/google/callback
 *   GET    /api/integrations
 *   GET    /api/integrations/:id
 *   DELETE /api/integrations/:id
 *   POST   /api/integrations/:id/probe
 *   GET    /api/integrations/:id/calendars
 *   GET    /api/integrations/:id/events
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  GCAL_APP_ID,
  GCAL_OAUTH_CALLBACK_PATH,
  GCAL_OAUTH_START_PATH,
  GCAL_READONLY_OAUTH_SCOPES,
  GCAL_STATUS_PATH,
  INTEGRATIONS_PATH,
  integrationFailure,
  statusForIntegrationError,
  type CalendarRangePreset,
  type GoogleCalendarConfigStatus,
  type IntegrationErrorKind,
} from '../../src/lib/integrations.ts';
import type { ServerConfig } from '../config.ts';
import { sendJson } from '../http.ts';
import type { SessionSource } from '../session/source.ts';
import {
  GoogleOAuthError,
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserEmail,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  refreshGoogleToken,
  revokeGoogleToken,
  type FetchLike,
} from '../integrations/googleCalendar.ts';
import {
  OAUTH_TX_COOKIE,
  buildOAuthTxCookie,
  clearOAuthTxCookie,
  computeCodeChallenge,
  decodeOAuthTx,
  encodeOAuthTx,
  generateCodeVerifier,
  generateOAuthState,
  readCookie,
  safeReturnTo,
} from '../integrations/oauth.ts';
import {
  createFileIntegrationStore,
  toPublicIntegration,
  type IntegrationStore,
  type StoredIntegration,
} from '../integrations/store.ts';

export type IntegrationsRouter = (req: IncomingMessage, res: ServerResponse, path: string) => void;

export type IntegrationsDeps = {
  config: ServerConfig;
  sessionSource: SessionSource;
  store: IntegrationStore;
  fetcher?: FetchLike;
  now?: () => Date;
};

const REFRESH_SKEW_MS = 60_000;
const LOCAL_DEV_OWNER = 'local-dev';

function fail(
  res: ServerResponse,
  kind: IntegrationErrorKind,
  message: string,
  retryable = false,
): void {
  sendJson(res, statusForIntegrationError(kind), integrationFailure(kind, message, retryable));
}

function redirect(res: ServerResponse, location: string, setCookies?: string[]): void {
  if (setCookies && setCookies.length > 0) {
    res.setHeader('set-cookie', setCookies);
  }
  res.statusCode = 302;
  res.setHeader('location', location);
  res.setHeader('cache-control', 'no-store');
  res.end();
}

function isSecureRequest(req: IncomingMessage): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
}

function deriveRedirectUri(req: IncomingMessage, config: ServerConfig): string {
  if (config.googleOAuth.redirectUri) return config.googleOAuth.redirectUri;
  const host = (req.headers.host ?? `localhost:${config.port}`).trim();
  const proto = isSecureRequest(req) ? 'https' : 'http';
  return `${proto}://${host}${GCAL_OAUTH_CALLBACK_PATH}`;
}

function googleStatusFor(req: IncomingMessage, config: ServerConfig): GoogleCalendarConfigStatus {
  const missing: string[] = [];
  if (!config.googleOAuth.clientId) missing.push('GOOGLE_OAUTH_CLIENT_ID');
  if (!config.googleOAuth.clientSecret) missing.push('GOOGLE_OAUTH_CLIENT_SECRET');
  return {
    configured: missing.length === 0,
    missing,
    redirectUri: deriveRedirectUri(req, config),
    scopes: GCAL_READONLY_OAUTH_SCOPES,
    readOnly: true,
  };
}

function resolveRangeWindow(
  url: URL,
  now: Date,
): { timeMin: string; timeMax: string; label: string } {
  const explicitMin = url.searchParams.get('timeMin');
  const explicitMax = url.searchParams.get('timeMax');
  if (explicitMin && explicitMax) {
    const minDate = new Date(explicitMin);
    const maxDate = new Date(explicitMax);
    if (!Number.isNaN(minDate.getTime()) && !Number.isNaN(maxDate.getTime()) && maxDate > minDate) {
      return {
        timeMin: minDate.toISOString(),
        timeMax: maxDate.toISOString(),
        label: 'custom window',
      };
    }
  }
  const range = (url.searchParams.get('range') || '7d') as CalendarRangePreset;
  if (range === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { timeMin: start.toISOString(), timeMax: end.toISOString(), label: 'today' };
  }
  if (range === '30d') {
    const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    return { timeMin: now.toISOString(), timeMax: end.toISOString(), label: 'next 30 days' };
  }
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { timeMin: now.toISOString(), timeMax: end.toISOString(), label: 'next 7 days' };
}

/**
 * Resolve the acting tenant. When an IdP is configured (`pending-idp`), fail
 * closed with `null` unless verified. In local single-operator dev mode
 * (`CHORD_ISSUER` unset), prefer the dev session cookie if present, otherwise
 * fall back to the local dev owner so local OAuth testing works out of the box.
 */
async function resolveOwnerId(
  req: IncomingMessage,
  sessionSource: SessionSource,
): Promise<string | null> {
  const session = await sessionSource.read(req);
  if (session) return session.id;
  if (sessionSource.mode === 'dev') return LOCAL_DEV_OWNER;
  return null;
}

export function createIntegrationsRouter(deps: IntegrationsDeps): IntegrationsRouter {
  const fetcher: FetchLike = deps.fetcher ?? fetch;
  const nowFn = deps.now ?? (() => new Date());

  async function ensureFreshAccessToken(
    ownerId: string,
    record: StoredIntegration,
  ): Promise<{ ok: true; accessToken: string; record: StoredIntegration } | { ok: false; kind: IntegrationErrorKind; message: string }> {
    const nowMs = nowFn().getTime();
    if (record.tokens.expiresAt - nowMs > REFRESH_SKEW_MS) {
      return { ok: true, accessToken: record.tokens.accessToken, record };
    }
    if (!record.tokens.refreshToken) {
      deps.store.updateStatus(ownerId, record.id, 'expired', {
        detail: 'Access token expired and no refresh token is stored. Reauthorize to reconnect.',
        updatedAt: nowFn().toISOString(),
      });
      return {
        ok: false,
        kind: 'revoked',
        message: 'Google authorization expired. Reauthorize to reconnect.',
      };
    }
    if (!deps.config.googleOAuth.clientId || !deps.config.googleOAuth.clientSecret) {
      return {
        ok: false,
        kind: 'not_configured',
        message: 'Google OAuth credentials are missing on the server.',
      };
    }
    try {
      const refreshed = await refreshGoogleToken(
        {
          clientId: deps.config.googleOAuth.clientId,
          clientSecret: deps.config.googleOAuth.clientSecret,
          refreshToken: record.tokens.refreshToken,
        },
        fetcher,
        nowMs,
      );
      const iso = nowFn().toISOString();
      const updated =
        deps.store.updateTokens(ownerId, record.id, refreshed, {
          status: 'connected',
          statusDetail: undefined,
          updatedAt: iso,
        }) ?? record;
      deps.store.appendActivity(ownerId, record.id, {
        at: iso,
        text: 'Refreshed Google OAuth access token automatically.',
      });
      return { ok: true, accessToken: refreshed.accessToken, record: updated };
    } catch (err) {
      const iso = nowFn().toISOString();
      if (err instanceof GoogleOAuthError && err.code === 'revoked') {
        deps.store.updateStatus(ownerId, record.id, 'revoked', {
          detail: err.message,
          updatedAt: iso,
        });
        deps.store.appendActivity(ownerId, record.id, {
          at: iso,
          text: 'Token refresh rejected by Google (revoked or expired).',
        });
        return { ok: false, kind: 'revoked', message: err.message };
      }
      return {
        ok: false,
        kind: 'upstream',
        message: err instanceof Error ? err.message : 'Failed to refresh Google token.',
      };
    }
  }

  return (req, res, path) => {
    void (async () => {
      const method = (req.method ?? 'GET').toUpperCase();
      const fullUrl = new URL(req.url ?? '/', 'http://localhost');

      // 1. Provider configuration status (honest readiness check, no secrets exposed)
      if (path === GCAL_STATUS_PATH && method === 'GET') {
        sendJson(res, 200, { ok: true, status: googleStatusFor(req, deps.config) });
        return;
      }

      const ownerId = await resolveOwnerId(req, deps.sessionSource);
      if (!ownerId) {
        fail(res, 'unauthorized', 'Sign in to manage integrations.');
        return;
      }

      // 2. OAuth start -> redirect to Google consent screen with PKCE + signed state cookie
      if (path === GCAL_OAUTH_START_PATH && method === 'GET') {
        const status = googleStatusFor(req, deps.config);
        if (!status.configured) {
          fail(
            res,
            'not_configured',
            `Google OAuth is not configured on the server. Set ${status.missing.join(' and ')} in .env.local and restart.`,
          );
          return;
        }
        const state = generateOAuthState();
        const codeVerifier = generateCodeVerifier();
        const codeChallenge = computeCodeChallenge(codeVerifier);
        const returnTo = safeReturnTo(fullUrl.searchParams.get('returnTo'), '/connect');
        const loginHint = fullUrl.searchParams.get('loginHint')?.trim() || undefined;

        const txCookie = encodeOAuthTx(
          {
            state,
            codeVerifier,
            ownerId,
            returnTo,
            createdAt: nowFn().getTime(),
          },
          deps.store.secretKey,
        );
        const authUrl = buildGoogleAuthUrl({
          clientId: deps.config.googleOAuth.clientId,
          redirectUri: status.redirectUri,
          state,
          codeChallenge,
          loginHint,
        });
        redirect(res, authUrl, [buildOAuthTxCookie(txCookie, isSecureRequest(req))]);
        return;
      }

      // 3. OAuth callback -> validate state + PKCE, exchange tokens, encrypt & persist
      if (path === GCAL_OAUTH_CALLBACK_PATH && method === 'GET') {
        const secure = isSecureRequest(req);
        const clearCookie = [clearOAuthTxCookie(secure)];
        const oauthError = fullUrl.searchParams.get('error');
        if (oauthError) {
          const msg =
            oauthError === 'access_denied'
              ? 'Google authorization was cancelled.'
              : `Google returned OAuth error: ${oauthError}`;
          redirect(
            res,
            `/connect/apps/${GCAL_APP_ID}?oauth_error=${encodeURIComponent(msg)}`,
            clearCookie,
          );
          return;
        }

        const code = fullUrl.searchParams.get('code')?.trim() ?? '';
        const returnedState = fullUrl.searchParams.get('state')?.trim() ?? '';
        const rawTx = readCookie(req, OAUTH_TX_COOKIE);
        const tx = decodeOAuthTx(rawTx, deps.store.secretKey, nowFn().getTime());

        if (!tx || !code || !returnedState || tx.state !== returnedState || tx.ownerId !== ownerId) {
          redirect(
            res,
            `/connect/apps/${GCAL_APP_ID}?oauth_error=${encodeURIComponent('Authorization session expired or state mismatch. Please try again.')}`,
            clearCookie,
          );
          return;
        }

        const status = googleStatusFor(req, deps.config);
        if (!status.configured) {
          redirect(
            res,
            `/connect/apps/${GCAL_APP_ID}?oauth_error=${encodeURIComponent('Google OAuth credentials are not configured on the server.')}`,
            clearCookie,
          );
          return;
        }

        try {
          const now = nowFn();
          const iso = now.toISOString();
          const tokens = await exchangeGoogleCode(
            {
              clientId: deps.config.googleOAuth.clientId,
              clientSecret: deps.config.googleOAuth.clientSecret,
              redirectUri: status.redirectUri,
              code,
              codeVerifier: tx.codeVerifier,
            },
            fetcher,
            now.getTime(),
          );
          const profile = await fetchGoogleUserEmail(tokens.accessToken, fetcher);
          const existing = deps.store.findByAccount(ownerId, GCAL_APP_ID, profile.email);
          const id = existing?.id ?? `live-gcal-${randomUUID().slice(0, 8)}`;
          const rawScopes = tokens.scope.split(/\s+/).filter(Boolean);
          const granted = rawScopes.some((sc) => sc.includes('calendar')) ? ['events-read'] : [];

          const record: StoredIntegration = {
            id,
            ownerId,
            appId: GCAL_APP_ID,
            account: profile.email,
            scope: 'personal',
            owner: profile.name || profile.email,
            status: 'connected',
            granted,
            rawScopes,
            connectedAt: existing?.connectedAt ?? iso,
            lastAccessedAt: iso,
            updatedAt: iso,
            activity: [
              {
                at: iso,
                text: existing
                  ? 'Reauthorized Google Calendar (read-only scope verified).'
                  : 'Connected Google Calendar with read-only access.',
              },
              ...(existing?.activity ?? []),
            ].slice(0, 40),
            tokens: {
              ...tokens,
              refreshToken: tokens.refreshToken ?? existing?.tokens.refreshToken,
            },
          };

          deps.store.upsert(ownerId, record);
          redirect(res, `/connect/integrations/${encodeURIComponent(id)}?connected=1`, clearCookie);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Google authorization failed.';
          redirect(
            res,
            `/connect/apps/${GCAL_APP_ID}?oauth_error=${encodeURIComponent(msg)}`,
            clearCookie,
          );
        }
        return;
      }

      // 4. List live integrations for owner
      if (path === INTEGRATIONS_PATH && method === 'GET') {
        const list = deps.store.list(ownerId).map(toPublicIntegration);
        sendJson(res, 200, { ok: true, integrations: list });
        return;
      }

      // 5. Integration-scoped routes: /api/integrations/:id[/probe|/calendars|/events]
      const match = path.match(/^\/api\/integrations\/([^/]+)(?:\/(probe|calendars|events))?$/);
      if (!match) {
        fail(res, 'not_found', 'Unknown integration path.');
        return;
      }
      const id = decodeURIComponent(match[1]!);
      const sub = match[2];
      const record = deps.store.get(ownerId, id);

      if (!record) {
        fail(res, 'not_found', 'Integration not found.');
        return;
      }

      if (!sub && method === 'GET') {
        sendJson(res, 200, { ok: true, integration: toPublicIntegration(record) });
        return;
      }

      if (!sub && method === 'DELETE') {
        const revokeTarget = record.tokens.refreshToken || record.tokens.accessToken;
        const revokedUpstream = revokeTarget ? await revokeGoogleToken(revokeTarget, fetcher) : false;
        deps.store.remove(ownerId, id);
        sendJson(res, 200, { ok: true, removed: id, revokedUpstream });
        return;
      }

      if (record.appId !== GCAL_APP_ID) {
        fail(res, 'contract', `Unsupported live connector provider: ${record.appId}`);
        return;
      }

      if (sub === 'probe' && method === 'POST') {
        const fresh = await ensureFreshAccessToken(ownerId, record);
        if (!fresh.ok) {
          fail(res, fresh.kind, fresh.message);
          return;
        }
        try {
          const cals = await listGoogleCalendars(fresh.accessToken, { maxResults: 5 }, fetcher);
          const iso = nowFn().toISOString();
          deps.store.updateStatus(ownerId, id, 'connected', {
            detail: undefined,
            lastAccessedAt: iso,
            updatedAt: iso,
          });
          const updated =
            deps.store.appendActivity(
              ownerId,
              id,
              { at: iso, text: `Verified connection (${cals.length} calendar${cals.length === 1 ? '' : 's'} reachable).` },
              iso,
            ) ?? record;
          sendJson(res, 200, { ok: true, integration: toPublicIntegration(updated), calendarsCount: cals.length });
        } catch (err) {
          const iso = nowFn().toISOString();
          if (err instanceof GoogleOAuthError && err.code === 'revoked') {
            deps.store.updateStatus(ownerId, id, 'revoked', { detail: err.message, updatedAt: iso });
            deps.store.appendActivity(ownerId, id, { at: iso, text: 'Connection check failed: authorization revoked.' });
            fail(res, 'revoked', err.message);
            return;
          }
          fail(res, 'upstream', err instanceof Error ? err.message : 'Calendar probe failed.', true);
        }
        return;
      }

      if (sub === 'calendars' && method === 'GET') {
        const fresh = await ensureFreshAccessToken(ownerId, record);
        if (!fresh.ok) {
          fail(res, fresh.kind, fresh.message);
          return;
        }
        try {
          const calendars = await listGoogleCalendars(fresh.accessToken, {}, fetcher);
          const iso = nowFn().toISOString();
          deps.store.updateStatus(ownerId, id, 'connected', { lastAccessedAt: iso, updatedAt: iso });
          sendJson(res, 200, { ok: true, calendars });
        } catch (err) {
          const iso = nowFn().toISOString();
          if (err instanceof GoogleOAuthError && err.code === 'revoked') {
            deps.store.updateStatus(ownerId, id, 'revoked', { detail: err.message, updatedAt: iso });
            fail(res, 'revoked', err.message);
            return;
          }
          fail(res, 'upstream', err instanceof Error ? err.message : 'Failed to list Google calendars.', true);
        }
        return;
      }

      if (sub === 'events' && method === 'GET') {
        const fresh = await ensureFreshAccessToken(ownerId, record);
        if (!fresh.ok) {
          fail(res, fresh.kind, fresh.message);
          return;
        }
        const calendarId = (fullUrl.searchParams.get('calendarId') || 'primary').trim();
        const query = fullUrl.searchParams.get('q')?.trim() || undefined;
        const { timeMin, timeMax, label } = resolveRangeWindow(fullUrl, nowFn());
        try {
          const events = await listGoogleCalendarEvents(
            fresh.accessToken,
            { calendarId, timeMin, timeMax, query },
            fetcher,
          );
          const iso = nowFn().toISOString();
          deps.store.updateStatus(ownerId, id, 'connected', { lastAccessedAt: iso, updatedAt: iso });
          const updated = deps.store.appendActivity(
            ownerId,
            id,
            {
              at: iso,
              text: `Read ${events.length} event${events.length === 1 ? '' : 's'} from ${calendarId === 'primary' ? 'Primary calendar' : calendarId} (${label}).`,
            },
            iso,
          );
          sendJson(res, 200, {
            ok: true,
            calendarId,
            timeMin,
            timeMax,
            events,
            ...(updated ? { integration: toPublicIntegration(updated) } : {}),
          });
        } catch (err) {
          const iso = nowFn().toISOString();
          if (err instanceof GoogleOAuthError && err.code === 'revoked') {
            deps.store.updateStatus(ownerId, id, 'revoked', { detail: err.message, updatedAt: iso });
            fail(res, 'revoked', err.message);
            return;
          }
          fail(res, 'upstream', err instanceof Error ? err.message : 'Failed to read Google Calendar events.', true);
        }
        return;
      }

      fail(res, 'contract', `Unsupported method ${method} for integration route.`);
    })().catch(() => {
      if (!res.headersSent) {
        fail(res, 'upstream', 'The integrations service failed unexpectedly.', true);
      }
    });
  };
}

export function createDefaultIntegrationsRouter(
  config: ServerConfig,
  sessionSource: SessionSource,
): IntegrationsRouter {
  const rootDir =
    config.storageDir === '' ? '.workbuddy/integrations' : `${config.storageDir}/integrations`;
  return createIntegrationsRouter({
    config,
    sessionSource,
    store: createFileIntegrationStore(rootDir, config.connectorEncryptionKey),
  });
}
