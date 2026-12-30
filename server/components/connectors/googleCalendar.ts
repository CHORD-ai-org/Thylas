/// <reference types="node" />
/**
 * `connector.google-calendar` — Read-only external-connector Component wrapping
 * `server/integrations/googleCalendar.ts` (Line 1 · W2).
 *
 * Security invariants:
 * - Tokens are fetched ONLY via server-side closure (`source.getAccessToken()`).
 * - Tokens NEVER enter `config`, `inspect`, `snapshot`, `execute`, errors, or events.
 * - Uses `weak` revision hashes and transitions honestly to `degraded('oauth_revoked')`
 *   on 401/invalid_grant or `unavailable('not_configured')` when OAuth is absent.
 */
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandFail,
  commandOk,
  estimateUtf8Bytes,
  inspectComponent,
  type CommandDefinition,
  type CommandExecutionContext,
  type ComponentCard,
  type ComponentContract,
  type ComponentDefinition,
  type ComponentHealthReport,
  type ComponentHealthState,
  type ComponentIndex,
  type ComponentInstance,
  type EventDefinition,
  type InspectFilter,
  type ProjectionSpec,
  type SnapshotOptions,
} from '../../../src/lib/component.ts';
import { hashOf } from '../../../src/lib/hash.ts';
import type { CalendarSummary, LiveIntegrationStatus } from '../../../src/lib/integrations.ts';
import {
  GoogleOAuthError,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  type FetchLike,
} from '../../integrations/googleCalendar.ts';
import { runCommandPipeline } from '../registry.ts';

export type GoogleCalendarConnectionState = {
  configured: boolean;
  status?: LiveIntegrationStatus;
  detail?: string;
};

export interface GoogleCalendarSource {
  getConnectionState(): Promise<GoogleCalendarConnectionState>;
  getAccessToken(): Promise<string>;
  markStatus?(status: LiveIntegrationStatus, detail?: string): Promise<void>;
  fetcher?: FetchLike;
}

export type GoogleCalendarConfig = {
  integrationId: string;
  defaultCalendarId?: string;
};

const COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'gcal.probe',
    summary: 'Check read-only connectivity to the connected Google Calendar account.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'low' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'gcal.list_calendars',
    summary: 'List calendars visible to the connected Google account.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'low' },
    inputSchema: {
      type: 'object',
      properties: { maxResults: { type: 'integer', minimum: 1, maximum: 100 } },
      additionalProperties: false,
    },
  },
  {
    id: 'gcal.list_events',
    summary: 'List upcoming events within a bounded time window.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'low' },
    inputSchema: {
      type: 'object',
      required: ['timeMin', 'timeMax'],
      properties: {
        calendarId: { type: 'string', minLength: 1 },
        timeMin: { type: 'string', minLength: 1 },
        timeMax: { type: 'string', minLength: 1 },
        query: { type: 'string' },
        maxResults: { type: 'integer', minimum: 1, maximum: 100 },
      },
      additionalProperties: false,
    },
  },
];

const EVENTS: readonly EventDefinition[] = [
  {
    type: 'gcal.health_degraded',
    summary: 'Emitted when the Google Calendar connector degrades (e.g. OAuth revoked).',
    payloadSchema: { type: 'object', required: ['reasonCode'] },
    coalesceKey: 'reasonCode',
  },
  {
    type: 'gcal.health_recovered',
    summary: 'Emitted when the Google Calendar connector returns to active state.',
    payloadSchema: { type: 'object' },
  },
];

const PROJECTION: ProjectionSpec = {
  rendererKind: 'calendar-agenda',
  slots: ['chip', 'card', 'panel', 'inspector'],
  slotConfigs: {
    card: { maxItems: 5 },
    panel: { maxItems: 40 },
  },
  interactiveCommands: ['gcal.list_events'],
};

function mapConnectionState(conn: GoogleCalendarConnectionState): {
  state: ComponentHealthState;
  reasonCode?: string;
  message?: string;
} {
  if (!conn.configured) {
    return {
      state: 'unavailable',
      reasonCode: 'not_configured',
      message: conn.detail ?? 'Google Calendar OAuth credentials are not configured',
    };
  }
  switch (conn.status) {
    case 'connected':
      return { state: 'active' };
    case 'revoked':
      return {
        state: 'degraded',
        reasonCode: 'oauth_revoked',
        message: 'Google Calendar authorization was revoked. Reauthorize to continue.',
      };
    case 'expired':
      return {
        state: 'degraded',
        reasonCode: 'oauth_expired',
        message: 'Google Calendar authorization expired. Reauthorize to continue.',
      };
    default:
      return {
        state: 'degraded',
        reasonCode: 'upstream_error',
        message: conn.detail ?? 'Google Calendar connection is currently unhealthy',
      };
  }
}

export function createGoogleCalendarDefinition(
  source: GoogleCalendarSource,
): ComponentDefinition<GoogleCalendarConfig> {
  return {
    kind: 'connector.google-calendar',
    version: '1.0.0',
    statefulness: 'reference-backed',
    origin: 'external-connector',
    configSchema: {
      type: 'object',
      required: ['integrationId'],
      properties: {
        integrationId: { type: 'string', minLength: 1 },
        defaultCalendarId: { type: 'string', minLength: 1 },
      },
      additionalProperties: false,
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';
      let lastObservedHealth: ComponentHealthState = 'paused';
      let cachedWeakState: { revision: string; calendars: CalendarSummary[] } | null = null;

      function emitIfChanged(report: ComponentHealthReport): void {
        if (report.state !== lastObservedHealth) {
          lastObservedHealth = report.state;
          deps.emitHealthTransition?.(report);
        }
      }

      async function getHealth(): Promise<ComponentHealthReport> {
        const checkedAt = deps.nowIso();
        if (lifecycleState === 'paused' || lifecycleState === 'disposed') {
          return { state: lifecycleState, checkedAt, reasonCode: `lifecycle_${lifecycleState}` };
        }
        const mapped = mapConnectionState(await source.getConnectionState());
        const report: ComponentHealthReport = {
          state: mapped.state,
          checkedAt,
          ...(mapped.reasonCode ? { reasonCode: mapped.reasonCode } : {}),
          ...(mapped.message ? { message: mapped.message } : {}),
        };
        emitIfChanged(report);
        return report;
      }

      function computeWeakRevision(data: unknown): string {
        return `weak:${hashOf(data).slice(0, 16)}`;
      }

      function inspect(depth: 'L0'): ComponentCard;
      function inspect(depth: 'L1'): ComponentIndex;
      function inspect(depth: 'L2', filter?: InspectFilter): ComponentContract;
      function inspect(depth: 'L0' | 'L1' | 'L2', filter?: InspectFilter) {
        return inspectComponent({
          card: {
            id: meta.id,
            kind: 'connector.google-calendar',
            version: '1.0.0',
            statefulness: 'reference-backed',
            origin: 'external-connector',
            scope: meta.scope,
            projectable: true,
            health: lastObservedHealth,
            summary: 'Read-only access to Google Calendar list and upcoming events.',
            forWork: 'Querying calendars and upcoming events on demand.',
            notFor: 'Creating, editing, deleting, or inviting calendar events.',
            tags: ['calendar', 'google', 'connector', 'read-only'],
          },
          commands: COMMANDS,
          emits: EVENTS,
          projection: PROJECTION,
          depth,
          filter,
        });
      }

      async function mapUpstreamError(err: unknown) {
        if (err instanceof GoogleOAuthError) {
          if (err.code === 'revoked') {
            await source.markStatus?.('revoked', 'oauth_revoked');
            const degradedReport: ComponentHealthReport = {
              state: 'degraded',
              checkedAt: deps.nowIso(),
              reasonCode: 'oauth_revoked',
              message: 'Google Calendar authorization was revoked.',
            };
            emitIfChanged(degradedReport);
            return commandFail('degraded', 'Google Calendar authorization was revoked.', {
              reasonCode: 'oauth_revoked',
            });
          }
          if (err.httpStatus === 429) {
            return commandFail('rate_limited', 'Google Calendar API rate limit reached.', {
              retryAfterMs: 1_000,
            });
          }
          return commandFail('upstream_error', `Google Calendar request failed (${err.httpStatus}).`, {
            reasonCode: `http_${err.httpStatus}`,
          });
        }
        return commandFail('upstream_error', 'Google Calendar upstream request failed.');
      }

      return {
        id: meta.id,
        kind: 'connector.google-calendar',
        version: '1.0.0',
        inspect,
        health: getHealth,

        async snapshot<T = unknown>(options?: SnapshotOptions) {
          const health = await getHealth();
          if (health.state !== 'active') {
            const payload = {
              integrationId: config.integrationId,
              status: health.state,
              reasonCode: health.reasonCode ?? health.state,
            };
            const rev = computeWeakRevision(payload);
            if (options?.ifNoneMatch === rev) {
              return buildNotModifiedSnapshot({
                componentId: meta.id,
                revision: rev,
                revisionStrength: 'weak',
                checkedAt: deps.nowIso(),
              });
            }
            return buildSnapshot({
              componentId: meta.id,
              revision: rev,
              revisionStrength: 'weak',
              capturedAt: deps.nowIso(),
              staleAfterMs: 15_000,
              data: payload as T,
              truncated: false,
            });
          }

          if (options?.ifNoneMatch && cachedWeakState?.revision === options.ifNoneMatch) {
            return buildNotModifiedSnapshot({
              componentId: meta.id,
              revision: cachedWeakState.revision,
              revisionStrength: 'weak',
              checkedAt: deps.nowIso(),
            });
          }

          const token = await source.getAccessToken();
          const calendars = await listGoogleCalendars(token, { maxResults: 50 }, source.fetcher);
          const fullPayload = { integrationId: config.integrationId, calendars };
          const fullRev = computeWeakRevision(fullPayload);
          cachedWeakState = { revision: fullRev, calendars };

          if (options?.ifNoneMatch === fullRev) {
            return buildNotModifiedSnapshot({
              componentId: meta.id,
              revision: fullRev,
              revisionStrength: 'weak',
              checkedAt: deps.nowIso(),
            });
          }

          let sliced = [...calendars];
          let truncated = false;
          const totalEstimatedBytes = estimateUtf8Bytes(fullPayload);
          if (options?.budget?.maxItems !== undefined && sliced.length > options.budget.maxItems) {
            sliced = sliced.slice(0, options.budget.maxItems);
            truncated = true;
          }
          if (options?.budget?.maxBytes !== undefined) {
            while (
              sliced.length > 0 &&
              estimateUtf8Bytes({ integrationId: config.integrationId, calendars: sliced }) >
                options.budget.maxBytes
            ) {
              sliced.pop();
              truncated = true;
            }
          }

          return buildSnapshot({
            componentId: meta.id,
            revision: fullRev,
            revisionStrength: 'weak',
            capturedAt: deps.nowIso(),
            staleAfterMs: 60_000,
            data: { integrationId: config.integrationId, calendars: sliced } as T,
            truncated,
            ...(truncated ? { totalEstimatedBytes } : {}),
            ...(options?.selector ? { selector: options.selector } : {}),
          });
        },

        async execute<T = unknown>(
          commandId: string,
          args: Record<string, unknown>,
          ctx: CommandExecutionContext,
        ) {
          return runCommandPipeline<T>({
            commands: COMMANDS,
            commandId,
            args,
            ctx,
            deps,
            getHealth,
            handler: async (cmd) => {
              try {
                const token = await source.getAccessToken();
                if (cmd.id === 'gcal.probe') {
                  const calendars = await listGoogleCalendars(token, { maxResults: 5 }, source.fetcher);
                  const payload = { ok: true, calendarCount: calendars.length };
                  return commandOk(payload as T, {
                    revision: computeWeakRevision(payload),
                    revisionStrength: 'weak',
                  });
                }
                if (cmd.id === 'gcal.list_calendars') {
                  const calendars = await listGoogleCalendars(
                    token,
                    { maxResults: typeof args.maxResults === 'number' ? args.maxResults : 50 },
                    source.fetcher,
                  );
                  const payload = { calendars };
                  return commandOk(payload as T, {
                    revision: computeWeakRevision(payload),
                    revisionStrength: 'weak',
                  });
                }
                if (cmd.id === 'gcal.list_events') {
                  const calendarId =
                    typeof args.calendarId === 'string'
                      ? args.calendarId
                      : (config.defaultCalendarId ?? 'primary');
                  const events = await listGoogleCalendarEvents(
                    token,
                    {
                      calendarId,
                      timeMin: String(args.timeMin),
                      timeMax: String(args.timeMax),
                      query: typeof args.query === 'string' ? args.query : undefined,
                      maxResults: typeof args.maxResults === 'number' ? args.maxResults : 40,
                    },
                    source.fetcher,
                  );
                  const payload = { calendarId, events };
                  return commandOk(payload as T, {
                    revision: computeWeakRevision(payload),
                    revisionStrength: 'weak',
                  });
                }
                return commandFail('not_found', `Unhandled command "${cmd.id}"`);
              } catch (err) {
                return mapUpstreamError(err);
              }
            },
          });
        },

        async lifecycle(action) {
          if (action === 'init' || action === 'resume') {
            lifecycleState = 'active';
            await getHealth();
          } else if (action === 'pause') {
            lifecycleState = 'paused';
            emitIfChanged(await getHealth());
          } else if (action === 'dispose') {
            lifecycleState = 'disposed';
            cachedWeakState = null;
            emitIfChanged(await getHealth());
          }
        },
      };
    },
  };
}
