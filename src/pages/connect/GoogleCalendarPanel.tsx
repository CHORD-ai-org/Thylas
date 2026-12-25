import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { appOf } from '../../data/connect';
import {
  GCAL_APP_ID,
  GCAL_OAUTH_START_PATH,
  type CalendarEventItem,
  type CalendarRangePreset,
  type CalendarSummary,
  type GoogleCalendarConfigStatus,
  type LiveIntegration,
} from '../../lib/integrations';
import { routes } from '../../lib/routes';
import {
  disconnectLiveIntegration,
  fetchGoogleCalendarStatus,
  fetchLiveCalendarEvents,
  fetchLiveCalendars,
  fetchLiveIntegrationById,
  probeLiveIntegration,
  useLiveIntegrations,
} from '../../state/integrations';
import { pushToast } from '../../state/toast';
import { Badge, Button, EmptyState, SelectMenu } from '../../components/ui';
import { PlainLayout } from '../../shell/layouts';
import { AppMark, ConnectShell, IntegrationStatus } from './parts';
import s from './connect.module.css';

function formatRelativeIso(iso: string | undefined): string {
  if (!iso) return 'never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatEventWindow(ev: CalendarEventItem): { day: string; time: string } {
  const start = new Date(ev.start);
  const end = new Date(ev.end);
  if (Number.isNaN(start.getTime())) {
    return { day: ev.start, time: ev.allDay ? 'All day' : '' };
  }
  const day = start.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  if (ev.allDay) {
    return { day, time: 'All day' };
  }
  const fmt = (d: Date) =>
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  return {
    day,
    time: Number.isNaN(end.getTime()) ? fmt(start) : `${fmt(start)} – ${fmt(end)}`,
  };
}

/**
 * Live OAuth setup section shown on `/connect/apps/app-gcal`.
 * Honest about server configuration: enables real OAuth redirect when
 * credentials exist, or renders the exact missing env vars and redirect URI.
 */
export function GoogleCalendarSetupCard() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<GoogleCalendarConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const oauthError = searchParams.get('oauth_error');
  const live = useLiveIntegrations();
  const existingGcal = live.items.filter((i) => i.appId === GCAL_APP_ID);

  useEffect(() => {
    let active = true;
    void fetchGoogleCalendarStatus().then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok) setStatus(res.status);
      else setLoadError(res.message);
    });
    return () => {
      active = false;
    };
  }, []);

  const copyRedirectUri = () => {
    if (!status?.redirectUri) return;
    void navigator.clipboard?.writeText(status.redirectUri).then(() => {
      setCopied(true);
      pushToast({ message: 'Copied redirect URI', tone: 'ok' });
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const startAuthorize = () => {
    window.location.assign(`${GCAL_OAUTH_START_PATH}?returnTo=${encodeURIComponent('/connect')}`);
  };

  return (
    <div className={s.gcalSetupWrap} data-gcal-setup>
      {oauthError ? (
        <div className={s.oauthAlert} role="alert" data-gcal-oauth-error>
          {oauthError}
        </div>
      ) : null}

      {existingGcal.length > 0 ? (
        <div className={s.oauthSuccess}>
          <span>
            Already connected as <strong>{existingGcal[0]!.account}</strong>.
          </span>
          <Link to={routes.connectIntegration(existingGcal[0]!.id)} className={s.linkArrow}>
            Open connection
          </Link>
        </div>
      ) : null}

      {loading ? (
        <p className={s.sectionNote}>Checking server OAuth configuration…</p>
      ) : loadError ? (
        <div className={s.oauthAlert} role="alert">
          {loadError}
        </div>
      ) : status ? (
        <>
          {!status.configured ? (
            <div className={s.setupBox} data-gcal-not-configured>
              <p className={s.setupTitle}>Server OAuth credentials required</p>
              <p className={s.setupHint}>
                Add the missing variables below to <code>.env.local</code>, restart the dev server,
                and register the redirect URI in Google Cloud Console (OAuth 2.0 Web Client with
                Google Calendar API enabled).
              </p>
              <div className={s.setupMissing}>
                {status.missing.map((envName) => (
                  <code key={envName} className={s.envPill}>
                    {envName}
                  </code>
                ))}
              </div>
              <div className={s.setupUriRow}>
                <span className={s.setupUriLabel}>Authorized redirect URI</span>
                <code className={s.setupUriCode} data-gcal-redirect-uri>
                  {status.redirectUri}
                </code>
                <Button size="sm" onClick={copyRedirectUri}>
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          ) : (
            <div className={s.setupBoxReady} data-gcal-ready>
              <p className={s.setupTitle}>Ready for read-only OAuth 2.0 (PKCE)</p>
              <p className={s.setupHint}>
                Tokens are stored locally encrypted with AES-256-GCM and never exposed to the browser.
                Thylas requests only <code>calendar.readonly</code>, <code>openid</code>, and{' '}
                <code>email</code>.
              </p>
            </div>
          )}

          <div className={s.sideActions}>
            <Button
              size="sm"
              variant="primary"
              disabled={!status.configured}
              onClick={startAuthorize}
              data-connect-authorize
            >
              {existingGcal.length > 0 ? 'Connect another Google account' : 'Authorize with Google'}
            </Button>
            <a
              className={s.linkArrow}
              href="https://developers.google.com/workspace/calendar/api/v3/reference"
              target="_blank"
              rel="noreferrer"
            >
              Calendar API docs
            </a>
          </div>
        </>
      ) : null}
    </div>
  );
}

const RANGE_OPTIONS: { id: CalendarRangePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Next 7 days' },
  { id: '30d', label: 'Next 30 days' },
];

/**
 * Live Google Calendar integration detail view (`/connect/integrations/live-gcal-...`).
 */
export function LiveGoogleCalendarDetail({ integrationId }: { integrationId: string }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const liveState = useLiveIntegrations();

  const [record, setRecord] = useState<LiveIntegration | null>(
    () => liveState.items.find((i) => i.id === integrationId) ?? null,
  );
  const [loadingRecord, setLoadingRecord] = useState(!record);
  const [calendars, setCalendars] = useState<CalendarSummary[]>([]);
  const [selectedCal, setSelectedCal] = useState('primary');
  const [range, setRange] = useState<CalendarRangePreset>('7d');
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const justConnected = searchParams.get('connected') === '1';

  useEffect(() => {
    const fromStore = liveState.items.find((i) => i.id === integrationId);
    if (fromStore) {
      setRecord(fromStore);
      setLoadingRecord(false);
    }
  }, [liveState.items, integrationId]);

  useEffect(() => {
    let active = true;
    void fetchLiveIntegrationById(integrationId).then((res) => {
      if (!active) return;
      setLoadingRecord(false);
      if (res.ok) setRecord(res.integration);
    });
    return () => {
      active = false;
    };
  }, [integrationId]);

  const loadCalendarsAndEvents = async (calId: string, nextRange: CalendarRangePreset, fetchCals: boolean) => {
    setEventsLoading(true);
    setEventsError(null);
    if (fetchCals) {
      const calRes = await fetchLiveCalendars(integrationId);
      if (calRes.ok) {
        setCalendars(calRes.calendars);
      }
    }
    const evRes = await fetchLiveCalendarEvents(integrationId, { calendarId: calId, range: nextRange });
    setEventsLoading(false);
    if (evRes.ok) {
      setEvents(evRes.events);
      if (evRes.integration) setRecord(evRes.integration);
    } else {
      setEvents([]);
      setEventsError(evRes.message);
    }
  };

  useEffect(() => {
    if (!record || record.status === 'revoked') return;
    void loadCalendarsAndEvents(selectedCal, range, calendars.length === 0);
  }, [record?.id, selectedCal, range]);

  const handleProbe = async () => {
    setProbing(true);
    const res = await probeLiveIntegration(integrationId);
    setProbing(false);
    if (res.ok) {
      setRecord(res.integration);
      pushToast({
        message: `Connection healthy (${res.calendarsCount} calendar${res.calendarsCount === 1 ? '' : 's'} reachable)`,
        tone: 'ok',
      });
    } else {
      pushToast({ message: res.message, tone: 'error' });
    }
  };

  const handleReauthorize = () => {
    const hint = record?.account ? `&loginHint=${encodeURIComponent(record.account)}` : '';
    window.location.assign(
      `${GCAL_OAUTH_START_PATH}?returnTo=${encodeURIComponent(routes.connectIntegration(integrationId))}${hint}`,
    );
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    const res = await disconnectLiveIntegration(integrationId);
    setDisconnecting(false);
    if (res.ok) {
      pushToast({
        message: res.revokedUpstream
          ? 'Disconnected and revoked Google token'
          : 'Disconnected Google Calendar locally',
        tone: 'plain',
      });
      navigate(routes.connect());
    } else {
      pushToast({ message: res.message, tone: 'error' });
    }
  };

  if (loadingRecord) {
    return (
      <PlainLayout wide>
        <ConnectShell title="Google Calendar" sub="Loading connection…">
          <p className={s.sectionNote}>Loading live connection metadata…</p>
        </ConnectShell>
      </PlainLayout>
    );
  }

  if (!record) {
    return (
      <PlainLayout wide>
        <ConnectShell title="Connection not found" sub="This connection does not exist or was disconnected.">
          <EmptyState
            title="No such connection"
            hint="Disconnected integrations are deleted from the encrypted local store."
            action={
              <Link to={routes.connect()} className={s.linkArrow}>
                Back to Connected
              </Link>
            }
          />
        </ConnectShell>
      </PlainLayout>
    );
  }

  const app = appOf(record.appId);
  const calendarOptions =
    calendars.length > 0
      ? calendars.map((c) => ({
          value: c.primary ? 'primary' : c.id,
          label: c.primary ? `${c.summary} (Primary)` : c.summary,
        }))
      : [{ value: 'primary', label: 'Primary calendar' }];

  return (
    <PlainLayout wide>
      <ConnectShell
        title={app?.name ?? 'Google Calendar'}
        sub={`${record.account} · live read-only OAuth connection (encrypted local store)`}
        actions={
          <Link to={routes.connect()} className={s.backLink}>
            Connected
          </Link>
        }
      >
        {justConnected ? (
          <div className={s.oauthSuccess} role="status" data-gcal-connected-banner>
            <span>Google Calendar connected. Read-only tokens encrypted and saved locally.</span>
          </div>
        ) : null}

        {record.status !== 'connected' ? (
          <div className={s.oauthAlert} role="alert">
            <span>
              {record.statusDetail ??
                'This Google authorization is expired or revoked. Reauthorize to restore read access.'}
            </span>
            <Button size="sm" variant="primary" onClick={handleReauthorize}>
              Reauthorize
            </Button>
          </div>
        ) : null}

        <header className={s.detailHead}>
          <AppMark appId={record.appId} />
          <div className={s.detailIdentity}>
            <span className={s.detailName}>
              {app?.name ?? 'Google Calendar'}
              <span className={s.liveBadge}>LIVE</span>
              <Badge>READ-ONLY</Badge>
            </span>
            <span className={s.detailMeta}>Account · {record.account}</span>
          </div>
          <div className={s.detailStatus}>
            <IntegrationStatus status={record.status} />
            <span className={s.detailSeen}>
              connected {formatRelativeIso(record.connectedAt)}
              {record.lastAccessedAt ? ` · accessed ${formatRelativeIso(record.lastAccessedAt)}` : ''}
            </span>
          </div>
        </header>

        {/* Live Calendar Preview */}
        <div className={s.section} data-gcal-preview>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Upcoming events</h2>
            <span className={s.sectionAside}>live fetch · reference only (not copied to disk)</span>
          </div>

          <div className={s.gcalToolbar}>
            <div className={s.gcalSelectWrap}>
              <SelectMenu
                value={selectedCal}
                options={calendarOptions}
                onChange={(val) => setSelectedCal(val)}
                ariaLabel="Select Google calendar"
              />
            </div>

            <div className={s.gcalRangePills} role="group" aria-label="Time window">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={[s.gcalRangeBtn, range === opt.id ? s.gcalRangeBtnOn : ''].join(' ').trim()}
                  aria-pressed={range === opt.id}
                  onClick={() => setRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className={s.gcalActions}>
              <Button
                size="sm"
                onClick={() => void loadCalendarsAndEvents(selectedCal, range, true)}
                disabled={eventsLoading}
              >
                {eventsLoading ? 'Loading…' : 'Refresh'}
              </Button>
              <Button size="sm" onClick={() => void handleProbe()} disabled={probing}>
                {probing ? 'Checking…' : 'Check connection'}
              </Button>
            </div>
          </div>

          {eventsError ? (
            <div className={s.oauthAlert} role="alert">
              {eventsError}
            </div>
          ) : eventsLoading && events.length === 0 ? (
            <p className={s.sectionNote}>Fetching upcoming events from Google Calendar…</p>
          ) : events.length === 0 ? (
            <p className={s.sectionNote}>No events scheduled in this window.</p>
          ) : (
            <ul className={s.eventList} data-gcal-events>
              {events.map((ev) => {
                const win = formatEventWindow(ev);
                return (
                  <li key={ev.id} className={s.eventRow}>
                    <div className={s.eventTime}>
                      <span className={s.eventDay}>{win.day}</span>
                      <span className={s.eventClock}>{win.time}</span>
                    </div>
                    <div className={s.eventBody}>
                      <span className={s.eventTitle}>
                        {ev.summary}
                        {ev.status === 'tentative' ? <Badge>TENTATIVE</Badge> : null}
                      </span>
                      <span className={s.eventMeta}>
                        {[
                          ev.location,
                          ev.attendeesCount > 0
                            ? `${ev.attendeesCount} attendee${ev.attendeesCount === 1 ? '' : 's'}`
                            : null,
                          ev.organizer ? `by ${ev.organizer}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'No additional metadata'}
                      </span>
                    </div>
                    <div className={s.eventLinks}>
                      {ev.hangoutLink ? (
                        <a
                          href={ev.hangoutLink}
                          target="_blank"
                          rel="noreferrer"
                          className={s.linkArrow}
                        >
                          Meet
                        </a>
                      ) : null}
                      {ev.htmlLink ? (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className={s.backLink}
                        >
                          Open
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Permissions & Boundaries */}
        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Permissions</h2>
            <span className={s.sectionAside}>strictly read-only</span>
          </div>
          <div className={s.scopeList}>
            <div className={s.scopeRow}>
              <span className={s.scopeLabel}>Read events & calendars</span>
              <span className={s.scopeDetail}>
                <code>calendar.readonly</code> — lists calendars and reads event times, titles,
                locations, and attendees on demand.
              </span>
            </div>
            <div className={s.scopeRow}>
              <span className={s.scopeLabel}>Account identity</span>
              <span className={s.scopeDetail}>
                <code>openid email</code> — identifies which Google account this connection belongs to.
              </span>
            </div>
          </div>
          <div className={s.beyond}>
            <p className={s.beyondTitle}>Not possible with the granted scopes</p>
            <ul className={s.beyondList}>
              <li>Create, edit, or delete calendar events — write scopes are never requested.</li>
              <li>Send or modify meeting invitations or RSVPs.</li>
              <li>Read Gmail, Google Drive, or other Google Workspace services.</li>
            </ul>
          </div>
        </div>

        {/* Real Activity Log */}
        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Activity</h2>
            <span className={s.sectionAside}>{record.activity.length} recorded</span>
          </div>
          {record.activity.length > 0 ? (
            <div className={s.log}>
              {record.activity.map((entry, idx) => (
                <div key={`${entry.at}-${idx}`} className={s.logItem}>
                  <span className={s.logWhen}>{formatRelativeIso(entry.at)}</span>
                  <span>{entry.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className={s.sectionNote}>No activity recorded yet.</p>
          )}
        </div>

        {/* Settings */}
        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Settings</h2>
          </div>
          <div className={s.sideActions}>
            <Button size="sm" onClick={handleReauthorize}>
              Reauthorize
            </Button>
            {confirming ? null : (
              <Button size="sm" onClick={() => setConfirming(true)} data-connect-disconnect>
                Disconnect
              </Button>
            )}
          </div>

          {confirming ? (
            <div
              className={s.confirm}
              role="group"
              aria-label="Disconnect Google Calendar"
              data-connect-confirm
            >
              <p className={s.confirmTitle}>Disconnect {record.account} from Google Calendar?</p>
              <p className={s.confirmWhat}>
                Thylas revokes the OAuth token with Google and deletes the encrypted credentials from
                your local store. Reconnecting requires authorizing with Google again.
              </p>
              <div className={s.confirmActions}>
                <Button
                  size="sm"
                  className={s.danger}
                  disabled={disconnecting}
                  onClick={() => void handleDisconnect()}
                >
                  {disconnecting ? 'Disconnecting…' : 'Disconnect'}
                </Button>
                <Button size="sm" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </ConnectShell>
    </PlainLayout>
  );
}
