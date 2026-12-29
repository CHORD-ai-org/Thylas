import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { routes } from '../../lib/routes';
import {
  APP_CATEGORY_LABEL,
  AUTH_LABEL,
  CATALOG,
  appOf,
  catalogByShelf,
  grantedScopes,
} from '../../data/connect';
import {
  connectLog,
  customIntegrations,
  disconnectIntegration,
  integrationsView,
  integrationViewById,
  registerCustom,
  useConnect,
  type CustomAuth,
  type CustomKind,
} from '../../state/connect';
import { GCAL_APP_ID, isLiveIntegrationId } from '../../lib/integrations';
import { useLiveIntegrations } from '../../state/integrations';
import { Badge, Button, Chip, EmptyState, StatusDot } from '../../components/ui';
import { IconSearch } from '../../components/icons';
import { PlainLayout } from '../../shell/layouts';
import { ConnectShelfGrid } from './ConnectShelfGrid';
import { GoogleCalendarSetupCard, LiveGoogleCalendarDetail } from './GoogleCalendarPanel';
import { AppMark, ConnectShell, ConnectTabs, IntegrationStatus, ScopeBadge, TierWord } from './parts';
import s from './connect.module.css';

/* Connect — pitch-black, borderless 2-column shelf gallery on /connect (default)
   and /connect/discover, with full-color vector brand icons, `+` vs `⋮` actions,
   live Google Calendar OAuth, and clean detail / custom views. */

type GalleryScope = 'all' | 'connected';

function ConnectGallery({ defaultScope = 'all', onlyUnconnected = false }: { defaultScope?: GalleryScope; onlyUnconnected?: boolean }) {
  useConnect();
  const live = useLiveIntegrations();
  const sampleItems = integrationsView();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<GalleryScope>(defaultScope);

  const connectedAppIds = useMemo(
    () => new Set([...live.items.map((i) => i.appId), ...sampleItems.map((i) => i.appId)]),
    [live.items, sampleItems],
  );

  const filteredApps = useMemo(() => {
    if (onlyUnconnected) {
      return CATALOG.filter((a) => !connectedAppIds.has(a.id));
    }
    if (scope === 'connected') {
      return CATALOG.filter((a) => connectedAppIds.has(a.id));
    }
    return CATALOG;
  }, [onlyUnconnected, scope, connectedAppIds]);

  const shelves = useMemo(() => catalogByShelf(filteredApps, query), [filteredApps, query]);
  const totalConnected = live.items.length + sampleItems.length;

  return (
    <main className={s.galleryStage} data-scroll-region="page" data-connect-gallery>
      <div className={s.galleryInner}>
        <header className={s.galleryHead}>
          <div className={s.galleryTitleBlock}>
            <h1 className={s.galleryTitle}>{onlyUnconnected ? 'Discover' : 'Connect'}</h1>
            <p className={s.gallerySub}>
              {onlyUnconnected
                ? 'Explore apps you can attach to workspaces and coworkers.'
                : 'Connect tools, knowledge bases, and developer platforms. Google Calendar supports live read-only OAuth.'}
            </p>
          </div>

          <div className={s.galleryControls}>
            <label className={s.searchBox}>
              <IconSearch size={14} />
              <input
                type="search"
                className={s.searchInput}
                aria-label="Search connectors"
                placeholder="Search connectors..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
        </header>

        <ConnectTabs
          trailing={
            !onlyUnconnected ? (
              <div className={s.scopeSwitch} role="group" aria-label="Filter gallery">
                <button
                  type="button"
                  className={[s.scopePill, scope === 'all' ? s.scopePillOn : ''].filter(Boolean).join(' ')}
                  aria-pressed={scope === 'all'}
                  onClick={() => setScope('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={[s.scopePill, scope === 'connected' ? s.scopePillOn : ''].filter(Boolean).join(' ')}
                  aria-pressed={scope === 'connected'}
                  onClick={() => setScope('connected')}
                >
                  Connected
                  <span className={s.scopePillCount}>{totalConnected}</span>
                </button>
              </div>
            ) : null
          }
        />

        <div className={s.galleryBody}>
          {shelves.length === 0 ? (
            <EmptyState
              title={query.trim() ? 'No connector matches this search' : 'No connections yet'}
              hint={
                query.trim()
                  ? 'Try another app name or clear the search query.'
                  : 'Switch to All to connect Google Calendar or browse available apps.'
              }
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setScope('all');
                  }}
                >
                  Show all connectors
                </Button>
              }
            />
          ) : (
            <ConnectShelfGrid
              shelves={shelves}
              liveItems={live.items}
              sampleItems={sampleItems}
              forceExpand={Boolean(query.trim()) || scope === 'connected'}
            />
          )}
        </div>
      </div>
    </main>
  );
}

/* ---- Default /connect (Unified Editorial Shelf Gallery) ------------------ */

export function ConnectConnected() {
  return <ConnectGallery defaultScope="all" />;
}

/* ---- /connect/discover (Available / Unconnected Gallery) ----------------- */

export function ConnectDiscover() {
  return <ConnectGallery onlyUnconnected />;
}

/* ---- Integration detail -------------------------------------------------- */

export function ConnectIntegrationDetail() {
  const { integrationId } = useParams();
  if (isLiveIntegrationId(integrationId)) {
    return <LiveGoogleCalendarDetail integrationId={integrationId!} />;
  }
  return <SampleIntegrationDetail integrationId={integrationId} />;
}

function SampleIntegrationDetail({ integrationId }: { integrationId: string | undefined }) {
  const navigate = useNavigate();
  const { removed } = useConnect();
  const integration = integrationViewById(integrationId);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!integration) {
    return (
      <PlainLayout wide>
        <ConnectShell title="Connection not found" sub="This connection does not exist.">
          <EmptyState
            title="No such connection"
            hint="Disconnected connections do not come back here."
            action={<Link to={routes.connect()} className={s.linkArrow}>Back to Connect</Link>}
          />
        </ConnectShell>
      </PlainLayout>
    );
  }

  const app = appOf(integration.appId);
  const scopes = grantedScopes(integration);

  const disconnect = () => {
    disconnectIntegration(integration.id);
    navigate(routes.connect());
  };

  return (
    <PlainLayout wide>
      <ConnectShell
        title={app?.name ?? integration.appId}
        sub={`${integration.account} · ${integration.scope === 'org' ? `shared with ${integration.owner}` : 'personal connection'}`}
        actions={<Link to={routes.connect()} className={s.backLink}>← All connectors</Link>}
      >
        <header className={s.detailHead}>
          <AppMark appId={integration.appId} />
          <div className={s.detailIdentity}>
            <span className={s.detailName}>
              {app?.name ?? integration.appId}
              <ScopeBadge integration={integration} />
            </span>
            <span className={s.detailMeta}>
              {integration.scope === 'org' ? `Organisation · ${integration.owner}` : `Owner · ${integration.owner}`}
            </span>
          </div>
          <div className={s.detailStatus}>
            <IntegrationStatus />
            <span className={s.detailSeen}>
              connected {integration.connected}
              {integration.lastAccessed ? ` · accessed ${integration.lastAccessed}` : ''}
            </span>
          </div>
        </header>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Permissions</h2>
            <span className={s.sectionAside}>{scopes.length} of {app?.scopes.length ?? 0} catalog scopes granted</span>
          </div>
          {scopes.length === 0 ? (
            <p className={s.sectionNote}>No scopes.</p>
          ) : (
            <div className={s.scopeList}>
              {scopes.map((scope) => (
                <div key={scope.id} className={s.scopeRow}>
                  <span className={s.scopeLabel}>{scope.label}</span>
                  <span className={s.scopeDetail}>{scope.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Capabilities</h2>
            <span className={s.sectionAside}>what Thylas can do through this connection</span>
          </div>
          <div className={s.capList}>
            {integration.capabilities.map((cap) => (
              <div key={cap.id} className={s.capItem}>
                <span className={s.capLabel}>
                  {cap.label}
                  <span className={s.capVia}>via {cap.via}</span>
                </span>
                {cap.note ? <span className={s.capNote}>{cap.note}</span> : null}
              </div>
            ))}
          </div>
          {integration.beyond ? (
            <div className={s.beyond}>
              <p className={s.beyondTitle}>Not possible with the granted scopes</p>
              <ul className={s.beyondList}>
                {integration.beyond.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Activity</h2>
          </div>
          {integration.activity ? (
            <div className={s.log}>
              {integration.activity.map((entry, i) => (
                <div key={i} className={s.logItem}>
                  <span className={s.logWhen}>{entry.when}</span>
                  <span>{entry.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className={s.sectionNote}>No activity recorded.</p>
          )}
        </div>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Settings</h2>
          </div>
          {notice ? (
            <p className={s.sectionNote} role="status">
              {notice}
            </p>
          ) : null}
          <div className={s.sideActions}>
            <Button
              size="sm"
              onClick={() =>
                setNotice('Authorization happens with the provider; no provider is connected in this build, so nothing is re-granted.')
              }
            >
              Reauthorize
            </Button>
            {confirming ? null : (
              <Button size="sm" onClick={() => setConfirming(true)} data-connect-disconnect>
                Disconnect
              </Button>
            )}
          </div>

          {confirming ? (
            <div className={s.confirm} role="group" aria-label={`Disconnect ${app?.name ?? integration.appId}`} data-connect-confirm>
              <p className={s.confirmTitle}>Disconnect {integration.account} from {app?.name ?? integration.appId}?</p>
              <p className={s.confirmWhat}>
                Thylas loses the {scopes.length === 0 ? 'access' : `${scopes.length} scope${scopes.length === 1 ? '' : 's'}`} listed
                above, and the activity record stops meaning anything. Making the connection again
                means authorizing with the provider — there is no undo here, because there is no
                backend to undo against.
              </p>
              <div className={s.confirmActions}>
                <Button size="sm" className={s.danger} onClick={disconnect}>
                  Disconnect
                </Button>
                <Button size="sm" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {removed.length > 0 ? (
            <p className={s.sectionNote}>
              {removed.length} connection{removed.length === 1 ? '' : 's'} disconnected in this session.
            </p>
          ) : null}
        </div>
      </ConnectShell>
    </PlainLayout>
  );
}

/* ---- App detail ---------------------------------------------------------- */

export function ConnectAppDetail() {
  const { appId } = useParams();
  const app = appOf(appId);
  const [notice, setNotice] = useState<string | null>(null);

  if (!app) {
    return (
      <PlainLayout wide>
        <ConnectShell title="Application not found">
          <EmptyState
            title="No such application"
            hint="Not in the catalog."
            action={<Link to={routes.connect()} className={s.linkArrow}>Back to Connect</Link>}
          />
        </ConnectShell>
      </PlainLayout>
    );
  }

  return (
    <PlainLayout wide>
      <ConnectShell
        title={app.name}
        sub={app.blurb}
        actions={<Link to={routes.connect()} className={s.backLink}>← All connectors</Link>}
      >
        <header className={s.detailHead}>
          <AppMark appId={app.id} />
          <div className={s.detailIdentity}>
            <span className={s.detailName}>
              {app.name}
              <Badge>{APP_CATEGORY_LABEL[app.category].toUpperCase()}</Badge>
            </span>
            <span className={s.detailMeta}>Authorization · {AUTH_LABEL[app.auth]}</span>
          </div>
          <div className={s.detailStatus}>
            <TierWord app={app} />
          </div>
        </header>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>What a connection would grant</h2>
            <span className={s.sectionAside}>
              {app.scopes.length} scope{app.scopes.length === 1 ? '' : 's'}
            </span>
          </div>
          {app.scopes.length === 0 ? (
            <p className={s.sectionNote}>
              No scopes: {AUTH_LABEL[app.auth].toLowerCase()} — the app serves public data, and a
              connection holds no account.
            </p>
          ) : (
            <div className={s.scopeList}>
              {app.scopes.map((scope) => (
                <div key={scope.id} className={s.scopeRow}>
                  <span className={s.scopeLabel}>{scope.label}</span>
                  <span className={s.scopeDetail}>{scope.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Connection</h2>
          </div>
          {app.id === GCAL_APP_ID ? (
            <GoogleCalendarSetupCard />
          ) : (
            <>
              {notice ? (
                <p className={s.sectionNote} role="status">
                  {notice}
                </p>
              ) : null}
              {app.tier === 'available' ? (
                <div className={s.sideActions}>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      setNotice(
                        'Authorize would hand you to the provider. No OAuth client is connected in this build, so nothing is granted and nothing is connected.',
                      )
                    }
                    data-connect-authorize
                  >
                    Authorize
                  </Button>
                  {app.docs ? (
                    <a className={s.linkArrow} href={app.docs} target="_blank" rel="noreferrer">
                      Provider documentation
                    </a>
                  ) : null}
                </div>
              ) : (
                <p className={s.sectionNote}>{app.tierNote}</p>
              )}
            </>
          )}
        </div>
      </ConnectShell>
    </PlainLayout>
  );
}

/* ---- Custom integrations ------------------------------------------------- */

const KINDS: { id: CustomKind; label: string; blurb: string }[] = [
  {
    id: 'custom-api',
    label: 'Custom API',
    blurb: 'An external service Thylas would call. What it is: a service integration.',
  },
  {
    id: 'mcp-server',
    label: 'MCP server',
    blurb: 'A tool and context protocol to talk to. What it is: a communication protocol, not an identity.',
  },
  {
    id: 'webhook',
    label: 'Webhook',
    blurb: 'Somewhere events can be delivered. What it is: an event delivery mechanism, not a service to call.',
  },
];

const AUTHS: { id: CustomAuth; label: string; blurb: string }[] = [
  { id: 'oauth', label: 'OAuth', blurb: 'The provider authenticates the user and grants scopes.' },
  { id: 'api-key', label: 'API key', blurb: 'A secret held by the host; never stored in the page.' },
  { id: 'none', label: 'None', blurb: 'Public data, or an event sink that authenticates nobody.' },
];

export function ConnectCustom() {
  useConnect();
  const custom = customIntegrations();
  const log = connectLog();
  const [kind, setKind] = useState<CustomKind>('custom-api');
  const [auth, setAuth] = useState<CustomAuth>('oauth');
  const [label, setLabel] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<string | null>(null);

  const submit = () => {
    if (!label.trim()) {
      setError('A registration needs a name.');
      return;
    }
    if (!endpoint.trim()) {
      setError(kind === 'webhook' ? 'A webhook needs a URL to deliver to.' : 'A registration needs an endpoint.');
      return;
    }
    registerCustom({ label: label.trim(), kind, endpoint: endpoint.trim(), auth, note: note.trim() || undefined });
    setRegistered(`Registered ${label.trim()}. Nothing calls it in this build.`);
    setError(null);
    setLabel('');
    setEndpoint('');
    setNote('');
  };

  return (
    <PlainLayout wide>
      <ConnectShell
        title="Custom integrations"
        sub="Registration is local: a record of intent, not a working call."
      >
        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Four things that are not the same thing</h2>
          </div>
          <p className={s.quiet}>
            A kind says what the integration <em>is</em>. An authorization method says how it
            proves who it is. The three kinds below can each use any of the three methods —
            which is why they are chosen separately.
          </p>
          <div className={s.kindGrid}>
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                className={[s.kindCard, kind === k.id ? s.kindOn : ''].join(' ')}
                onClick={() => setKind(k.id)}
                aria-pressed={kind === k.id}
              >
                <span className={s.kindLabel}>{k.label}</span>
                <span className={s.kindBlurb}>{k.blurb}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={s.section}>
          <div className={s.sectionHead}>
            <h2 className={s.sectionTitle}>Register</h2>
          </div>
          {error ? (
            <p className={s.sectionNote} role="alert">
              {error}
            </p>
          ) : null}
          {registered ? (
            <p className={s.sectionNote} role="status">
              {registered}
            </p>
          ) : null}
          <div className={s.form}>
            <div className={s.formRow}>
              <span className={s.formLabel}>Name</span>
              <input
                className={s.input}
                aria-label="Integration name"
                value={label}
                maxLength={60}
                placeholder="Lab corpus API"
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className={s.formRow}>
              <span className={s.formLabel}>Endpoint</span>
              <input
                className={s.input}
                aria-label="Endpoint"
                value={endpoint}
                placeholder="https:// or stdio://"
                onChange={(e) => setEndpoint(e.target.value)}
              />
              <span className={s.formHint}>Recorded, never called. Nothing in this build opens a connection.</span>
            </div>
            <div className={s.formRow}>
              <span className={s.formLabel}>Kind</span>
              <div className={s.radioRow} role="group" aria-label="Kind">
                {KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className={[s.radio, kind === k.id ? s.radioOn : ''].join(' ')}
                    onClick={() => setKind(k.id)}
                    aria-pressed={kind === k.id}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.formRow}>
              <span className={s.formLabel}>Authorization method</span>
              <div className={s.radioRow} role="group" aria-label="Authorization method">
                {AUTHS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={[s.radio, auth === a.id ? s.radioOn : ''].join(' ')}
                    onClick={() => setAuth(a.id)}
                    aria-pressed={auth === a.id}
                    title={a.blurb}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.formRow}>
              <span className={s.formLabel}>Notes</span>
              <input
                className={s.input}
                aria-label="Notes"
                value={note}
                maxLength={120}
                placeholder="What this integration is for"
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className={s.formActions}>
              <Button size="sm" variant="primary" onClick={submit}>
                Register
              </Button>
              <span className={s.formHint}>Kept in this browser for this session of the demo.</span>
            </div>
          </div>

          {custom.length > 0 ? (
            <>
              <div className={s.sectionHead} style={{ marginTop: 'var(--s6)' }}>
                <h2 className={s.sectionTitle}>Registered in this session</h2>
                <span className={s.sectionAside}>{custom.length}</span>
              </div>
              <div className={s.registeredList}>
                {custom.map((entry) => (
                  <div key={entry.id} className={s.registeredRow} data-custom-row={entry.id}>
                    <span className={s.registeredMain}>
                      <span className={s.registeredTitle}>
                        {entry.label}
                        <Badge>{entry.kind.toUpperCase()}</Badge>
                      </span>
                      <span className={s.registeredMeta}>
                        {entry.endpoint} · {AUTH_LABEL[entry.auth]}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </span>
                    </span>
                    <Chip tone="plain">
                      <StatusDot tone="idle" /> Registered · not connected
                    </Chip>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {log.length > 0 ? (
            <div className={s.log} style={{ marginTop: 'var(--s6)', maxWidth: 720 }}>
              {log.slice(0, 5).map((d) => (
                <div key={d.id} className={s.logItem}>
                  <span className={s.logWhen}>{d.at.slice(11, 19)}</span>
                  <span>{d.text}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </ConnectShell>
    </PlainLayout>
  );
}
