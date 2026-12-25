import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { approximateRecentTimestamp, type ActivityEvent } from '../../lib/activity-heatmap';
import { routes } from '../../lib/routes';
import { THEME_LABEL } from '../../lib/theme';
import { RECENT, USER } from '../../data/mock';
import { recent } from '../../data/selectors';
import type { Workspace } from '../../data/types';
import { useChat } from '../../state/chat';
import { coworkersLog, coworkersView, useCoworkers } from '../../state/coworkers';
import { listNotes, useNotes } from '../../state/notes';
import { useWorkspaces } from '../../state/workspaces';
import { instancesView, useCompute } from '../../state/compute';
import { displayNameOf, prefsOf, setDisplayName, setPref, useUser, type Landing } from '../../state/user';
import { Button, EmptyState, Field } from '../../components/ui';
import { ContributionHeatmap } from '../../components/ContributionHeatmap';
import { PlainLayout } from '../../shell/layouts';
import s from './user.module.css';

const SECTIONS = [
  { id: 'identity', label: 'Identity', group: 'account' },
  { id: 'security', label: 'Security & sessions', group: 'account' },
  { id: 'preferences', label: 'Preferences', group: 'app' },
  { id: 'environment', label: 'My environment', group: 'app' },
] as const;

/** Discord groups settings into Account and App; the same split holds here. */
const NAV_GROUPS = [
  { id: 'account', label: 'Account' },
  { id: 'app', label: 'App' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

const LANDING_OPTIONS: { value: Landing; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'recently', label: 'Recently' },
  { value: 'notes', label: 'Notes' },
];

export function UserPage() {
  const { section = 'identity' } = useParams();
  const user = useUser();
  const workspaces = useWorkspaces();
  const chat = useChat();
  useNotes();
  useCoworkers();
  useCompute();
  const resources = instancesView();
  const prefs = prefsOf(user);

  const activityEvents = useMemo<ActivityEvent[]>(() => {
    const now = Date.now();
    const list: ActivityEvent[] = [];
    for (const conv of chat.conversations) {
      if (conv.messages.length === 0) {
        list.push({ at: conv.createdAt, category: 'thread' });
      } else {
        for (const msg of conv.messages) {
          list.push({ at: msg.at, category: 'thread' });
        }
      }
    }
    for (const note of listNotes()) {
      list.push({ at: note.updatedAt, category: 'note' });
    }
    for (const cw of coworkersView()) {
      list.push({ at: cw.createdAt, category: 'coworker' });
    }
    for (const item of coworkersLog()) {
      list.push({ at: item.at, category: 'coworker' });
    }
    for (const item of recent()) {
      const approx = approximateRecentTimestamp(item.when, now);
      if (approx !== null) {
        list.push({ at: approx, category: 'workspace' });
      }
    }
    return list;
  }, [chat.conversations]);

  const [notice, setNotice] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  const name = displayNameOf(user, USER.name);

  /* The one preference with a global effect is applied where it is changed:
     the row height is a CSS variable, and this is where the variable is set. */
  useEffect(() => {
    document.documentElement.style.setProperty('--h-row', prefs.density === 'compact' ? '26px' : '32px');
  }, [prefs.density]);

  const current: SectionId = (SECTIONS.some((x) => x.id === section) ? section : 'identity') as SectionId;

  const saveName = () => {
    setDisplayName(draftName);
    setEditingName(false);
    setNotice(
      draftName.trim()
        ? 'Name shown in this app only. The identity provider still holds the account.'
        : 'Name reset to what the identity provider holds.',
    );
  };

  const connectedCount = resources.filter((r) => r.connection === 'connected').length;

  /* Recent environments: the workspaces this person was last in, not the
     objects — the objects belong to Recently. Deleted workspaces are skipped
     by resolving against the live list. */
  const seen = new Set<string>();
  const recentEnv: Workspace[] = [];
  for (const item of RECENT) {
    if (seen.has(item.wsId)) continue;
    const ws = workspaces.find((w) => w.id === item.wsId);
    if (!ws) continue;
    seen.add(item.wsId);
    recentEnv.push(ws);
    if (recentEnv.length === 3) break;
  }

  return (
    <PlainLayout wide>
      {/* Profile header, Discord anatomy: a banner band, an avatar that overlaps
          its lower edge, then name and the one line of standing detail. */}
      <header className={s.profile}>
        <div className={s.banner} aria-hidden />
        <div className={s.profileRow}>
          <span className={s.bannerAvatar} aria-hidden>
            {name.slice(0, 1).toUpperCase()}
          </span>
          <div className={s.profileText}>
            <h1 className={s.profileTitle}>{name}</h1>
            <p className={s.profileMeta}>
              {USER.role} · member since {USER.memberSince}
            </p>
          </div>
          <Link className={s.primaryLink} to={routes.profileInit()} data-profile-init>
            Initialize profile from public sources
          </Link>
        </div>
      </header>

      {current === 'identity' ? <ContributionHeatmap events={activityEvents} /> : null}

      <div className={s.sheet}>
        <nav className={s.nav} aria-label="User sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className={s.navGroup}>
              <p className={s.navGroupLabel}>{group.label}</p>
              {SECTIONS.filter((item) => item.group === group.id).map((item) => (
                <NavLink
                  key={item.id}
                  to={routes.user(item.id)}
                  className={({ isActive }) => [s.navItem, isActive ? s.navOn : ''].join(' ')}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className={s.content}>
          {notice ? (
            <p className={s.notice} role="status">
              {notice}
            </p>
          ) : null}

          {current === 'identity' ? (
            <section className={s.section} aria-labelledby="user-identity">
              <h2 className={s.sectionTitle} id="user-identity">
                Identity
              </h2>
              <p className={s.sectionSub}>Name shown in this app only.</p>
              {/* The header already shows avatar, name and standing detail; the
                  section keeps only what can be acted on. */}
              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Avatar</p>
                  <p className={s.prefHint}>Avatars would live with the identity provider.</p>
                </div>
                <Button size="sm" disabled title="No avatar service is connected in this build.">
                  Change avatar
                </Button>
              </div>

              {editingName ? (
                <form
                  className={s.nameForm}
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveName();
                  }}
                >
                  <input
                    className={s.nameInput}
                    aria-label="Display name"
                    value={draftName}
                    maxLength={40}
                    onChange={(e) => setDraftName(e.target.value)}
                    autoFocus
                  />
                  <div className={s.nameFormActions}>
                    <Button size="sm" variant="primary" type="submit">
                      Save
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setEditingName(false);
                        setDraftName('');
                      }}
                    >
                      Cancel
                    </Button>
                    <span className={s.reason}>Empty saves the provider name back.</span>
                  </div>
                </form>
              ) : (
                <div className={s.nameFormActions}>
                  <Button
                    size="sm"
                    onClick={() => {
                      setDraftName(name === USER.name ? '' : name);
                      setEditingName(true);
                    }}
                  >
                    Edit display name
                  </Button>
                </div>
              )}

              <div className={s.fields}>
                <Field label="Display name">{name}</Field>
                <Field label="Username">{USER.username}</Field>
                <Field label="Email">{USER.email}</Field>
                <Field label="Account ID">
                  <span style={{ fontFamily: 'var(--mono)' }}>{USER.accountId}</span>
                </Field>
                <Field label="Role">{USER.role}</Field>
                <Field label="Member since">{USER.memberSince}</Field>
              </div>

              <div className={s.planCard}>
                <div>
                  <p className={s.planName}>{USER.plan} plan</p>
                  <p className={s.planMeta}>500 credits / month · 10 GB storage · 2 workspaces</p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setNotice('Plan changes happen at the billing provider; no provider is connected in this build.')}
                >
                  Manage plan
                </Button>
              </div>

              <div className={s.meters}>
                {[
                  { label: 'Credits this month', used: 42, total: 500, unit: 'credits', reset: 'Resets 1 Dec' },
                  { label: 'Storage', used: 3.1, total: 10, unit: 'GB', reset: 'No reset' },
                ].map((meter) => (
                  <div key={meter.label} className={s.meter}>
                    <div className={s.meterHead}>
                      <span>{meter.label}</span>
                      <span className={s.meterValue}>
                        {meter.used} / {meter.total} {meter.unit}
                      </span>
                    </div>
                    <div className={s.meterTrack}>
                      <span className={s.meterFill} style={{ width: `${(meter.used / meter.total) * 100}%` }} />
                    </div>
                    <p className={s.meterFoot}>{meter.reset}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {current === 'preferences' ? (
            <section className={s.section} aria-labelledby="user-prefs">
              <h2 className={s.sectionTitle} id="user-prefs">
                Preferences
              </h2>
              <div className={s.prefRow} data-pref-theme>
                <div>
                  <p className={s.prefLabel}>Theme</p>
                  <p className={s.prefHint}>Dark by default; warm paper and white are also available.</p>
                </div>
                <div className={s.prefControl}>
                  <div className={s.segmented} role="group" aria-label="Theme">
                    {(['warm', 'dark', 'light'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={[s.segment, prefs.theme === value ? s.segmentOn : ''].join(' ')}
                        onClick={() => setPref('theme', value)}
                        aria-pressed={prefs.theme === value}
                        data-theme-option={value}
                      >
                        {THEME_LABEL[value]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Language</p>
                  <p className={s.prefHint}>English only in v1; Chinese typography needs its own line heights.</p>
                </div>
                <span className={s.prefValue}>English</span>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Row density</p>
                </div>
                <div className={s.prefControl}>
                  <div className={s.segmented} role="group" aria-label="Row density">
                    {(['comfortable', 'compact'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={[s.segment, prefs.density === value ? s.segmentOn : ''].join(' ')}
                        onClick={() => setPref('density', value)}
                        aria-pressed={prefs.density === value}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Landing page</p>
                </div>
                <div className={s.prefControl}>
                  <select
                    className={s.select}
                    aria-label="Landing page"
                    value={prefs.landing}
                    onChange={(e) => setPref('landing', e.target.value as Landing)}
                  >
                    {LANDING_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Default workspace</p>
                </div>
                <div className={s.prefControl}>
                  <select
                    className={s.select}
                    aria-label="Default workspace"
                    value={prefs.defaultWorkspace ?? ''}
                    onChange={(e) => setPref('defaultWorkspace', e.target.value || null)}
                  >
                    <option value="">None set</option>
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Notifications</p>
                  <p className={s.prefHint}>No notification service exists.</p>
                </div>
                <div className={s.prefControl}>
                  <button type="button" className={s.prototypeSwitch} disabled title="No notification service is connected in this build.">
                    Off
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          {current === 'environment' ? (
            <section className={s.section} aria-labelledby="user-env">
              <h2 className={s.sectionTitle} id="user-env">
                My environment
              </h2>
              <div className={s.envList}>
                {prefs.defaultWorkspace ? (
                  <a className={s.envRow} href={routes.files(prefs.defaultWorkspace)}>
                    <span className={s.envMain}>
                      <span className={s.envTitle}>
                        {workspaces.find((w) => w.id === prefs.defaultWorkspace)?.name ?? 'Workspace no longer exists'}
                      </span>
                      <span className={s.envMeta}>Default workspace · from Preferences</span>
                    </span>
                    <span className={s.envAside}>Files →</span>
                  </a>
                ) : (
                  <div className={s.envRow}>
                    <span className={s.envMain}>
                      <span className={s.envTitle}>No default workspace</span>
                      <span className={s.envMeta}>Set one in Preferences.</span>
                    </span>
                  </div>
                )}

                <a className={s.envRow} href={routes.computeInstances()}>
                  <span className={s.envMain}>
                    <span className={s.envTitle}>Compute pool</span>
                    <span className={s.envMeta}>
                      {resources.length} machine{resources.length === 1 ? '' : 's'} · {connectedCount} connected —
                      the list itself lives in Compute
                    </span>
                  </span>
                  <span className={s.envAside}>Instances →</span>
                </a>

                <a className={s.envRow} href={`${routes.computeInstances()}?scope=personal`}>
                  <span className={s.envMain}>
                    <span className={s.envTitle}>Personal machines</span>
                    <span className={s.envMeta}>The pool filtered to what you own</span>
                  </span>
                  <span className={s.envAside}>Instances →</span>
                </a>

                {recentEnv.map((ws) => (
                  <a key={ws.id} className={s.envRow} href={routes.files(ws.id)}>
                    <span className={s.envMain}>
                      <span className={s.envTitle}>{ws.name}</span>
                      <span className={s.envMeta}>Recent environment · {ws.scope === 'org' ? 'organisation' : 'personal'}</span>
                    </span>
                    <span className={s.envAside}>Files →</span>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          {current === 'security' ? (
            <section className={s.section} aria-labelledby="user-sec">
              <h2 className={s.sectionTitle} id="user-sec">
                Security & sessions
              </h2>
              <div className={s.sessionRow}>
                <span className={s.sessionText}>
                  <span className={s.sessionTitle}>This browser</span>
                  <span className={s.sessionMeta}>Local profile · preferences and notes are stored on this machine.</span>
                </span>
                <span className={s.prefValue}>Active now</span>
              </div>

              <div className={s.fields}>
                <Field label="Authentication">Identity provider (CHORD) — not connected in this build</Field>
                <Field label="Authorized devices">None recorded</Field>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>API keys</p>
                  <p className={s.prefHint}>A key is shown once, at creation, and never again.</p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setNotice('Key issuance needs the API key service; it is not connected in this build.')}
                >
                  Create key
                </Button>
              </div>

              <div className={s.prefRow}>
                <div>
                  <p className={s.prefLabel}>Sign out</p>
                  <p className={s.prefHint}>No auth service is connected.</p>
                </div>
                <Button size="sm" disabled title="No auth service is connected in this build.">
                  Sign out
                </Button>
              </div>

              <EmptyState
                title="No security events"
                hint="No events in this build."
              />
            </section>
          ) : null}

          {!SECTIONS.some((x) => x.id === current) ? (
            <EmptyState title="No such section" hint="User has four sections; this is not one of them." />
          ) : null}
        </div>
      </div>
    </PlainLayout>
  );
}
