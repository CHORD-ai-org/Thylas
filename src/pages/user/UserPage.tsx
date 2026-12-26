import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { approximateRecentTimestamp, type ActivityEvent } from '../../lib/activity-heatmap';
import { routes } from '../../lib/routes';
import { THEME_LABEL } from '../../lib/theme';
import { RECENT, USER } from '../../data/mock';
import { recent } from '../../data/selectors';
import type { Workspace } from '../../data/types';
import { chooseAiModel, useAiSelection, useAiStatus } from '../../state/ai';
import { useChat } from '../../state/chat';
import { instancesView, useCompute } from '../../state/compute';
import { coworkersLog, coworkersView, useCoworkers } from '../../state/coworkers';
import { useLiveIntegrations } from '../../state/integrations';
import { listNotes, useNotes } from '../../state/notes';
import {
  setAppSetting,
  useAppSettings,
  type AgentPermissionMode,
  type InterfaceLayoutMode,
  type QueuedMessageMode,
  type SendMessageKey,
} from '../../state/settings';
import { pushToast } from '../../state/toast';
import { displayNameOf, prefsOf, setDisplayName, setPref, useUser, type Landing } from '../../state/user';
import { useWorkspaces, workspaceAccentOf } from '../../state/workspaces';
import {
  IconAccount,
  IconCheck,
  IconClose,
  IconFolder,
  IconSearch,
  IconSettings,
} from '../../components/icons';
import { ContributionHeatmap } from '../../components/ContributionHeatmap';
import { Button, EmptyState, Field, SelectMenu } from '../../components/ui';
import s from './user.module.css';

type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'shortcuts'
  | 'notifications'
  | 'models'
  | 'usage'
  | 'permissions'
  | 'profile'
  | 'environment';

type NavEntry = {
  id: SettingsSectionId;
  label: string;
  group: 'preferences' | 'agent' | 'system';
  keywords: string;
};

const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'general', label: 'General', group: 'preferences', keywords: 'layout knowledge software input queue send enter sleep dock updates landing default workspace version' },
  { id: 'appearance', label: 'Appearance', group: 'preferences', keywords: 'theme dark warm light black white density compact comfortable heatmap language' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', group: 'preferences', keywords: 'keys hotkeys ctrl cmd palette dock send navigate escape' },
  { id: 'notifications', label: 'Notifications', group: 'preferences', keywords: 'alerts mentions digest process run needs input' },
  { id: 'models', label: 'Models', group: 'agent', keywords: 'ai llm provider deepseek openai anthropic openrouter kimi default model' },
  { id: 'usage', label: 'Usage', group: 'agent', keywords: 'credits storage quota plan activity heatmap contributions' },
  { id: 'permissions', label: 'Permissions', group: 'agent', keywords: 'security sessions api keys sign out read-only confirm move up connectors' },
  { id: 'profile', label: 'Profile', group: 'agent', keywords: 'identity display name avatar email account id public sources' },
  { id: 'environment', label: 'Environments', group: 'system', keywords: 'compute pool machines integrations google calendar workspaces' },
];

const SECTION_META: Record<SettingsSectionId, { title: string; sub: string }> = {
  general: {
    title: 'General',
    sub: 'Configure your interface layout, chat input, application behavior, and workspace defaults.',
  },
  appearance: {
    title: 'Appearance',
    sub: 'Customize color palette, interface density, and visual density across workspaces.',
  },
  shortcuts: {
    title: 'Keyboard Shortcuts',
    sub: 'Navigation and composer shortcuts active across Thylas.',
  },
  notifications: {
    title: 'Notifications',
    sub: 'Control when Thylas surfaces local activity alerts and run state updates.',
  },
  models: {
    title: 'Models',
    sub: 'Choose the default reasoning provider and model served by your local backend.',
  },
  usage: {
    title: 'Usage',
    sub: 'Plan allowances, storage footprint, and your 52-week workspace activity.',
  },
  permissions: {
    title: 'Permissions & Security',
    sub: 'Control Coworker action gates, connector read policies, and active browser sessions.',
  },
  profile: {
    title: 'Profile',
    sub: 'Manage your display identity and initialize structured profile records.',
  },
  environment: {
    title: 'Environments',
    sub: 'Default workspace, compute pool status, and connected live integrations.',
  },
};

function resolveSection(raw: string | undefined): SettingsSectionId {
  if (raw === 'preferences') return 'appearance';
  if (raw === 'identity') return 'profile';
  if (raw === 'security') return 'permissions';
  const match = NAV_ENTRIES.find((item) => item.id === raw);
  return match ? match.id : 'general';
}

const LANDING_OPTIONS: { value: Landing; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'recently', label: 'Recently' },
  { value: 'notes', label: 'Notes' },
];

type SearchIndexItem = {
  title: string;
  hint: string;
  section: SettingsSectionId;
  sectionLabel: string;
};

const SEARCH_INDEX: readonly SearchIndexItem[] = [
  { title: 'Interface Layout', hint: 'Switch between Knowledge Work and Software Engineering layouts.', section: 'general', sectionLabel: 'General' },
  { title: 'Queued messages', hint: 'Configure whether follow-up messages queue or send immediately.', section: 'general', sectionLabel: 'General' },
  { title: 'Send message shortcut', hint: 'Choose Enter or Ctrl+Enter to send in the chat composer.', section: 'general', sectionLabel: 'General' },
  { title: 'Prevent sleep', hint: 'Prevent the computer from sleeping while Thylas is running.', section: 'general', sectionLabel: 'General' },
  { title: 'Keep Chat Dock ready', hint: 'Keep the chat dock accessible across workspaces and rooms.', section: 'general', sectionLabel: 'General' },
  { title: 'Automatic check for updates', hint: 'Prompt when a newer release is available.', section: 'general', sectionLabel: 'General' },
  { title: 'Landing page & Default workspace', hint: 'Choose where Thylas opens on startup.', section: 'general', sectionLabel: 'General' },
  { title: 'App version', hint: 'Inspect current Thylas build version.', section: 'general', sectionLabel: 'General' },
  { title: 'Theme (Black / Warm / White)', hint: 'Switch color palette across the entire workspace.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Row density', hint: 'Toggle between Comfortable and Compact list density.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Contribution heatmap', hint: 'Show 52-week GitHub-style activity heatmap.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Keyboard Shortcuts', hint: 'Command palette, dock toggle, composer send, and list navigation.', section: 'shortcuts', sectionLabel: 'Keyboard Shortcuts' },
  { title: 'Notification preferences', hint: 'Needs-input alerts, completed runs, and weekly digests.', section: 'notifications', sectionLabel: 'Notifications' },
  { title: 'Default AI provider & model', hint: 'Pick DeepSeek, OpenAI, Anthropic, OpenRouter, or Kimi.', section: 'models', sectionLabel: 'Models' },
  { title: 'Plan, credits & storage', hint: 'Monthly usage meters and 52-week workspace activity.', section: 'usage', sectionLabel: 'Usage' },
  { title: 'Agent action confirmation gate', hint: 'Require human approval before writes, workflows, or cross-object edits.', section: 'permissions', sectionLabel: 'Permissions' },
  { title: 'Sessions & API keys', hint: 'Active browser session and CHORD identity provider status.', section: 'permissions', sectionLabel: 'Permissions' },
  { title: 'Display name & Profile initialization', hint: 'Edit your name shown in Thylas or initialize from public sources.', section: 'profile', sectionLabel: 'Profile' },
  { title: 'Compute pool & Live integrations', hint: 'Connected machines, workspaces, and Google Calendar status.', section: 'environment', sectionLabel: 'Environments' },
];

function NavGlyph({ id }: { id: SettingsSectionId }) {
  const base = {
    width: 15,
    height: 15,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (id === 'general') return <IconSettings size={15} />;
  if (id === 'profile') return <IconAccount size={15} />;
  if (id === 'appearance') {
    return (
      <svg {...base} aria-hidden>
        <circle cx="8" cy="8" r="5.6" />
        <circle cx="6.2" cy="6.6" r="0.8" fill="currentColor" stroke="none" />
        <circle cx="9.6" cy="6.2" r="0.8" fill="currentColor" stroke="none" />
        <circle cx="6.5" cy="9.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'shortcuts') {
    return (
      <svg {...base} aria-hidden>
        <rect x="2" y="4" width="12" height="8" rx="1.6" />
        <path d="M4.5 7h1M7.5 7h1M10.5 7h1M5.5 9.6h5" />
      </svg>
    );
  }
  if (id === 'notifications') {
    return (
      <svg {...base} aria-hidden>
        <path d="M4.2 6.8a3.8 3.8 0 0 1 7.6 0c0 2.7.9 3.6 1.4 4.2H2.8c.5-.6 1.4-1.5 1.4-4.2Z" />
        <path d="M6.6 12.6a1.5 1.5 0 0 0 2.8 0" />
      </svg>
    );
  }
  if (id === 'models') {
    return (
      <svg {...base} aria-hidden>
        <path d="M8 2.2 9.4 6.2 13.4 7.6 9.4 9 8 13 6.6 9 2.6 7.6 6.6 6.2Z" />
      </svg>
    );
  }
  if (id === 'usage') {
    return (
      <svg {...base} aria-hidden>
        <path d="M3.2 12.6V8.4M6.4 12.6V5.6M9.6 12.6V7.2M12.8 12.6V3.6" />
      </svg>
    );
  }
  if (id === 'permissions') {
    return (
      <svg {...base} aria-hidden>
        <path d="M8 2.2 12.8 4v3.8c0 3-2 4.8-4.8 6-2.8-1.2-4.8-3-4.8-6V4Z" />
      </svg>
    );
  }
  return (
    <svg {...base} aria-hidden>
      <rect x="2.2" y="3" width="11.6" height="10" rx="1.8" />
      <path d="M5 6.5 6.8 8 5 9.5M8.2 9.5h2.6" />
    </svg>
  );
}

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={[s.switch, checked ? s.switchOn : ''].join(' ').trim()}
      onClick={() => onChange(!checked)}
    >
      <span className={s.switchThumb} aria-hidden />
    </button>
  );
}

export function UserPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const settings = useAppSettings();
  const workspaces = useWorkspaces();
  const chat = useChat();
  const aiStatus = useAiStatus();
  const aiSelection = useAiSelection();
  const liveIntegrations = useLiveIntegrations();
  useNotes();
  useCoworkers();
  useCompute();

  const resources = instancesView();
  const prefs = prefsOf(user);
  const current = resolveSection(section);
  const name = displayNameOf(user, USER.name);

  const [search, setSearch] = useState('');
  const [showAllWs, setShowAllWs] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--h-row',
      prefs.density === 'compact' ? '26px' : '32px',
    );
  }, [prefs.density]);

  const activityEvents = useMemo<ActivityEvent[]>(() => {
    const now = Date.now();
    const list: ActivityEvent[] = [];
    for (const conv of chat.conversations) {
      if (conv.messages.length === 0) {
        list.push({ at: conv.createdAt, category: 'thread' });
      } else {
        for (const msg of conv.messages) list.push({ at: msg.at, category: 'thread' });
      }
    }
    for (const note of listNotes()) list.push({ at: note.updatedAt, category: 'note' });
    for (const cw of coworkersView()) list.push({ at: cw.createdAt, category: 'coworker' });
    for (const item of coworkersLog()) list.push({ at: item.at, category: 'coworker' });
    for (const item of recent()) {
      const approx = approximateRecentTimestamp(item.when, now);
      if (approx !== null) list.push({ at: approx, category: 'workspace' });
    }
    return list;
  }, [chat.conversations]);

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return SEARCH_INDEX.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q),
    );
  }, [search]);

  const connectedCount = resources.filter((r) => r.connection === 'connected').length;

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

  const visibleWorkspaces = showAllWs ? workspaces : workspaces.slice(0, 3);

  const saveName = () => {
    setDisplayName(draftName);
    setEditingName(false);
    pushToast({
      message: draftName.trim() ? `Display name updated to “${draftName.trim()}”` : 'Display name reset to default',
      tone: 'ok',
    });
  };

  const goSection = (id: SettingsSectionId) => {
    setSearch('');
    setNotice(null);
    const routeKey = id === 'profile' ? 'identity' : id;
    navigate(routes.user(routeKey));
  };

  const meta = SECTION_META[current];

  const workspaceSelectOptions = [
    { value: '', label: 'None set' },
    ...workspaces.map((ws) => ({ value: ws.id, label: ws.name })),
  ];

  return (
    <div className={s.studio} data-settings-studio>
      {/* Left Settings Sidebar */}
      <aside className={s.sidebar} aria-label="Settings navigation">
        <div className={s.searchWrap}>
          <div className={s.searchBox}>
            <IconSearch size={14} />
            <input
              type="search"
              className={s.searchInput}
              placeholder="Search settings"
              aria-label="Search settings"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-settings-search
            />
            {search ? (
              <button
                type="button"
                className={s.searchClear}
                aria-label="Clear settings search"
                onClick={() => setSearch('')}
              >
                <IconClose size={11} />
              </button>
            ) : null}
          </div>
        </div>

        <nav className={s.navScroll}>
          {(
            [
              { id: 'preferences', label: 'Preferences' },
              { id: 'agent', label: 'Agent' },
              { id: 'system', label: 'System' },
            ] as const
          ).map((group) => (
            <div key={group.id} className={s.navGroup}>
              <p className={s.navGroupLabel}>{group.label}</p>
              {NAV_ENTRIES.filter((entry) => entry.group === group.id).map((entry) => {
                const active = !search.trim() && current === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={[s.navItem, active ? s.navItemOn : ''].join(' ').trim()}
                    aria-current={active ? 'page' : undefined}
                    data-settings-nav={entry.id}
                    onClick={() => goSection(entry.id)}
                  >
                    <span className={s.navIcon}>
                      <NavGlyph id={entry.id} />
                    </span>
                    <span className={s.navLabel}>{entry.label}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {/* Workspaces quick settings (mirrors PROJECTS block in reference) */}
          <div className={s.navGroup}>
            <p className={s.navGroupLabel}>Workspaces</p>
            {visibleWorkspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                className={s.navItem}
                onClick={() => navigate(`${routes.workspace(ws.id)}?settings=1`)}
                title={`Open ${ws.name} settings`}
              >
                <span
                  className={s.navIcon}
                  style={{ color: `var(--cover-${workspaceAccentOf(ws)})`, opacity: 0.92 }}
                >
                  <IconFolder size={15} />
                </span>
                <span className={s.navLabel}>{ws.name}</span>
              </button>
            ))}
            {workspaces.length > 3 ? (
              <button
                type="button"
                className={s.navSubLink}
                onClick={() => setShowAllWs((v) => !v)}
              >
                {showAllWs ? 'Show Less' : 'Show All'}
              </button>
            ) : null}
          </div>

          <div className={s.navGroup}>
            <p className={s.navGroupLabel}>Not in Workspace</p>
            <button
              type="button"
              className={s.navItem}
              onClick={() => navigate(routes.chat())}
            >
              <span className={s.navLabel}>Conversations</span>
            </button>
          </div>
        </nav>

        {/* Pinned bottom user profile card */}
        <div className={s.sidebarFoot}>
          <button
            type="button"
            className={s.userFootBtn}
            onClick={() => goSection('profile')}
            data-settings-profile-foot
          >
            <span className={s.userFootAvatar} aria-hidden>
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className={s.userFootMeta}>
              <span className={s.userFootName}>{name}</span>
              <span className={s.userFootEmail}>{USER.email}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Right Settings Content Pane */}
      <main className={s.main} data-scroll-region="settings">
        <button
          type="button"
          className={s.closeBtn}
          aria-label="Close settings"
          title="Back to Overview"
          onClick={() => navigate(routes.overview())}
          data-settings-close
        >
          <IconClose size={16} />
        </button>

        <div className={s.mainInner}>
          {search.trim() ? (
            <>
              <header className={s.pageHead}>
                <h1 className={s.pageTitle}>Search results</h1>
                <p className={s.pageSub}>
                  {searchMatches.length} setting{searchMatches.length === 1 ? '' : 's'} matching “{search.trim()}”
                </p>
              </header>
              {searchMatches.length === 0 ? (
                <EmptyState
                  title="No matching settings"
                  hint="Try searching for layout, theme, models, shortcuts, or permissions."
                  action={
                    <Button size="sm" onClick={() => setSearch('')}>
                      Clear search
                    </Button>
                  }
                />
              ) : (
                <div className={s.groupCard} data-settings-search-results>
                  {searchMatches.map((item) => (
                    <button
                      key={`${item.section}-${item.title}`}
                      type="button"
                      className={s.searchResultRow}
                      onClick={() => goSection(item.section)}
                    >
                      <span className={s.rowText}>
                        <span className={s.rowLabel}>{item.title}</span>
                        <span className={s.rowHint}>{item.hint}</span>
                      </span>
                      <span className={s.statusPill}>{item.sectionLabel}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <header className={s.pageHead}>
                <h1 className={s.pageTitle}>{meta.title}</h1>
                <p className={s.pageSub}>{meta.sub}</p>
              </header>

              {notice ? (
                <p className={s.notice} role="status">
                  {notice}
                </p>
              ) : null}

              {/* 1. GENERAL (Reference hero screen) */}
              {current === 'general' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-layout">
                    <h2 className={s.blockTitle} id="sec-layout">
                      Interface Layout
                    </h2>
                    <div className={s.layoutGrid} role="radiogroup" aria-label="Interface layout">
                      {(
                        [
                          {
                            id: 'knowledge' as InterfaceLayoutMode,
                            title: 'Knowledge Work',
                            desc: 'Simplified interface for research, writing, and everyday tasks.',
                            icon: (
                              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="2.5" y="5.5" width="13" height="9" rx="1.8" />
                                <path d="M6.5 5.5V4.2A1.2 1.2 0 0 1 7.7 3h2.6a1.2 1.2 0 0 1 1.2 1.2v1.3" />
                              </svg>
                            ),
                          },
                          {
                            id: 'engineering' as InterfaceLayoutMode,
                            title: 'Software Engineering',
                            desc: 'Full interface for coding, developer tools, and managing agents.',
                            icon: (
                              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                                <path d="m11.8 3.2 3 3-8.6 8.6-3-3 8.6-8.6Z" />
                                <path d="m3.6 3.6 3.1 3.1M11.3 11.3l3.1 3.1" />
                              </svg>
                            ),
                          },
                        ] as const
                      ).map((opt) => {
                        const active = settings.interfaceLayout === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={[s.layoutCard, active ? s.layoutCardOn : ''].join(' ').trim()}
                            data-layout-option={opt.id}
                            onClick={() => {
                              setAppSetting('interfaceLayout', opt.id);
                              pushToast({ message: `Switched layout to ${opt.title}`, tone: 'plain' });
                            }}
                          >
                            <span className={s.layoutIcon} aria-hidden>
                              {opt.icon}
                            </span>
                            <span className={s.layoutCardTitle}>{opt.title}</span>
                            <span className={s.layoutCardDesc}>{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-input">
                    <h2 className={s.blockTitle} id="sec-input">
                      Input Box
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Queued messages</p>
                          <p className={s.rowHint}>Configure when follow-up messages are sent.</p>
                          <button
                            type="button"
                            className={s.rowInlineLink}
                            onClick={() => goSection('shortcuts')}
                          >
                            Keyboard shortcuts ⓘ
                          </button>
                        </div>
                        <div className={s.rowControl}>
                          <div className={s.segPill} role="group" aria-label="Queued messages">
                            {(
                              [
                                { id: 'queue' as QueuedMessageMode, label: 'Queue' },
                                { id: 'immediate' as QueuedMessageMode, label: 'Send Immediately' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                className={[s.segBtn, settings.queuedMessages === opt.id ? s.segBtnOn : ''].join(' ').trim()}
                                aria-pressed={settings.queuedMessages === opt.id}
                                onClick={() => setAppSetting('queuedMessages', opt.id)}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Send message</p>
                          <p className={s.rowHint}>Choose which key sends a message in the chat composer.</p>
                        </div>
                        <div className={s.rowControl}>
                          <div className={s.segPill} role="group" aria-label="Send message key">
                            {(
                              [
                                { id: 'enter' as SendMessageKey, label: 'Enter' },
                                { id: 'ctrl-enter' as SendMessageKey, label: 'Ctrl+Enter' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                className={[s.segBtn, settings.sendKey === opt.id ? s.segBtnOn : ''].join(' ').trim()}
                                aria-pressed={settings.sendKey === opt.id}
                                onClick={() => setAppSetting('sendKey', opt.id)}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-app">
                    <h2 className={s.blockTitle} id="sec-app">
                      Application
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Prevent sleep</p>
                          <p className={s.rowHint}>
                            Prevent the computer from sleeping while long agent sessions are running.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={settings.preventSleep}
                          label="Prevent sleep"
                          onChange={(v) => setAppSetting('preventSleep', v)}
                        />
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Keep Chat Dock ready</p>
                          <p className={s.rowHint}>
                            Keep the dock accessible via Ctrl+J across workspaces, files, and boards.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={settings.keepDockReady}
                          label="Keep Chat Dock ready"
                          onChange={(v) => setAppSetting('keepDockReady', v)}
                        />
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Automatic check for updates</p>
                          <p className={s.rowHint}>
                            Automatically prompt you when a new Thylas build is available.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={settings.autoCheckUpdates}
                          label="Automatic check for updates"
                          onChange={(v) => setAppSetting('autoCheckUpdates', v)}
                        />
                      </div>
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-defaults">
                    <h2 className={s.blockTitle} id="sec-defaults">
                      Workspace Defaults
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Landing page</p>
                          <p className={s.rowHint}>First screen opened when launching Thylas.</p>
                        </div>
                        <div className={s.selectWrap}>
                          <SelectMenu
                            value={prefs.landing}
                            options={LANDING_OPTIONS}
                            onChange={(val) => setPref('landing', val as Landing)}
                            ariaLabel="Landing page"
                            placement="up"
                          />
                        </div>
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Default workspace</p>
                          <p className={s.rowHint}>Workspace pre-selected for quick materials and uploads.</p>
                        </div>
                        <div className={s.selectWrap}>
                          <SelectMenu
                            value={prefs.defaultWorkspace ?? ''}
                            options={workspaceSelectOptions}
                            onChange={(val) => setPref('defaultWorkspace', val || null)}
                            ariaLabel="Default workspace"
                            placement="up"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-version">
                    <h2 className={s.blockTitle} id="sec-version">
                      Version
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <p className={s.rowLabel}>App version</p>
                        <span className={s.monoVal}>0.1.0</span>
                      </div>
                    </div>
                  </section>
                </>
              ) : null}

              {/* 2. APPEARANCE */}
              {current === 'appearance' ? (
                <section className={s.block} aria-labelledby="sec-appearance">
                  <h2 className={s.blockTitle} id="sec-appearance">
                    Theme & Display
                  </h2>
                  <div className={s.groupCard}>
                    <div className={s.row} data-pref-theme>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Color theme</p>
                        <p className={s.rowHint}>Dark by default; warm paper and crisp white are one click away.</p>
                      </div>
                      <div className={s.segPill} role="group" aria-label="Theme">
                        {(['dark', 'warm', 'light'] as const).map((value) => (
                          <button
                            key={value}
                            type="button"
                            className={[s.segBtn, prefs.theme === value ? s.segBtnOn : ''].join(' ').trim()}
                            onClick={() => setPref('theme', value)}
                            aria-pressed={prefs.theme === value}
                            data-theme-option={value}
                          >
                            {THEME_LABEL[value]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Row density</p>
                        <p className={s.rowHint}>Adjust vertical spacing across file tables, lists, and logs.</p>
                      </div>
                      <div className={s.segPill} role="group" aria-label="Row density">
                        {(['comfortable', 'compact'] as const).map((value) => (
                          <button
                            key={value}
                            type="button"
                            className={[s.segBtn, prefs.density === value ? s.segBtnOn : ''].join(' ').trim()}
                            onClick={() => setPref('density', value)}
                            aria-pressed={prefs.density === value}
                          >
                            {value === 'comfortable' ? 'Comfortable' : 'Compact'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Show activity heatmap</p>
                        <p className={s.rowHint}>Display the 52-week contribution heatmap on Profile and Usage.</p>
                      </div>
                      <ToggleSwitch
                        checked={settings.showHeatmap}
                        label="Show activity heatmap"
                        onChange={(v) => setAppSetting('showHeatmap', v)}
                      />
                    </div>

                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Interface language</p>
                        <p className={s.rowHint}>English only in v1.</p>
                      </div>
                      <span className={s.monoVal}>English</span>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 3. KEYBOARD SHORTCUTS */}
              {current === 'shortcuts' ? (
                <section className={s.block} aria-labelledby="sec-shortcuts">
                  <h2 className={s.blockTitle} id="sec-shortcuts">
                    Global & Composer
                  </h2>
                  <div className={s.groupCard}>
                    {[
                      { label: 'Command palette (Search & Jump)', keys: ['Ctrl', 'K'] },
                      { label: 'Toggle Chat Dock', keys: ['Ctrl', 'J'] },
                      { label: 'Send message in Composer', keys: settings.sendKey === 'enter' ? ['Enter'] : ['Ctrl', 'Enter'] },
                      { label: 'Navigate lists in Recently', keys: ['J', 'K'] },
                      { label: 'Dismiss menu or drawer', keys: ['Esc'] },
                    ].map((sc) => (
                      <div key={sc.label} className={s.row}>
                        <p className={s.rowLabel}>{sc.label}</p>
                        <span className={s.kbdGroup}>
                          {sc.keys.map((k) => (
                            <kbd key={k} className={s.kbd}>
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* 4. NOTIFICATIONS */}
              {current === 'notifications' ? (
                <section className={s.block} aria-labelledby="sec-notif">
                  <h2 className={s.blockTitle} id="sec-notif">
                    Activity & Alerts
                  </h2>
                  <div className={s.groupCard}>
                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Coworker needs input</p>
                        <p className={s.rowHint}>Highlight when a process or Move UP proposal awaits confirmation.</p>
                      </div>
                      <ToggleSwitch
                        checked={settings.notifyNeedsInput}
                        label="Coworker needs input"
                        onChange={(v) => setAppSetting('notifyNeedsInput', v)}
                      />
                    </div>
                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Run completed</p>
                        <p className={s.rowHint}>Show a toast when long-running workspace jobs finish.</p>
                      </div>
                      <ToggleSwitch
                        checked={settings.notifyRunComplete}
                        label="Run completed"
                        onChange={(v) => setAppSetting('notifyRunComplete', v)}
                      />
                    </div>
                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Weekly summary digest</p>
                        <p className={s.rowHint}>Stored locally; external email delivery is not connected yet.</p>
                      </div>
                      <ToggleSwitch
                        checked={settings.notifyWeeklyDigest}
                        label="Weekly summary digest"
                        onChange={(v) => setAppSetting('notifyWeeklyDigest', v)}
                      />
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 5. MODELS */}
              {current === 'models' ? (
                <section className={s.block} aria-labelledby="sec-models">
                  <h2 className={s.blockTitle} id="sec-models">
                    Configured Providers
                  </h2>
                  {!aiStatus ? (
                    <p className={s.rowHint}>Probing local model endpoint (`/api/ai/status`)…</p>
                  ) : (
                    <div className={s.groupCard}>
                      {(aiStatus.providers ?? []).map((provider) => (
                        <div key={provider.id} className={s.row} style={{ alignItems: 'flex-start' }}>
                          <div className={s.rowText}>
                            <p className={s.rowLabel}>{provider.label}</p>
                            <p className={s.rowHint}>
                              {provider.configured
                                ? 'Key active on server · select a default model below.'
                                : `Unconfigured — set the ${provider.label} API key in .env.local to enable.`}
                            </p>
                            <div className={s.modelList}>
                              {provider.models.map((modelId) => {
                                const selected =
                                  aiSelection?.provider === provider.id &&
                                  aiSelection?.model === modelId;
                                return (
                                  <button
                                    key={modelId}
                                    type="button"
                                    disabled={!provider.configured}
                                    className={[s.modelChip, selected ? s.modelChipOn : ''].join(' ').trim()}
                                    onClick={() => {
                                      chooseAiModel({ provider: provider.id, model: modelId });
                                      pushToast({ message: `Default model set to ${modelId}`, tone: 'ok' });
                                    }}
                                  >
                                    {selected ? <IconCheck size={11} /> : null}
                                    <span>{modelId}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <span
                            className={[s.statusPill, provider.configured ? s.statusPillOk : ''].join(' ').trim()}
                          >
                            {provider.configured ? 'Configured' : 'Missing key'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              {/* 6. USAGE */}
              {current === 'usage' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-plan">
                    <h2 className={s.blockTitle} id="sec-plan">
                      Plan & Allowance
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>{USER.plan} plan</p>
                          <p className={s.rowHint}>500 credits / month · 10 GB storage · {workspaces.length} workspaces</p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() =>
                            setNotice('Plan changes happen at the billing provider; no billing provider is connected in this build.')
                          }
                        >
                          Manage plan
                        </Button>
                      </div>
                      {[
                        { label: 'Credits this month', used: 42, total: 500, unit: 'credits', foot: 'Resets 1 Jan' },
                        { label: 'Local storage footprint', used: 3.1, total: 10, unit: 'GB', foot: 'Indexed locally' },
                      ].map((meter) => (
                        <div key={meter.label} className={s.row} style={{ display: 'block' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <span className={s.rowLabel}>{meter.label}</span>
                            <span className={s.monoVal}>
                              {meter.used} / {meter.total} {meter.unit}
                            </span>
                          </div>
                          <div className={s.meterTrack}>
                            <span
                              className={s.meterFill}
                              style={{ width: `${Math.min(100, (meter.used / meter.total) * 100)}%` }}
                            />
                          </div>
                          <p className={s.rowHint} style={{ marginTop: 6 }}>
                            {meter.foot}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {settings.showHeatmap ? <ContributionHeatmap events={activityEvents} /> : null}
                </>
              ) : null}

              {/* 7. PERMISSIONS & SECURITY */}
              {current === 'permissions' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-agent-perm">
                    <h2 className={s.blockTitle} id="sec-agent-perm">
                      Agent & Move UP Gates
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Default action policy</p>
                          <p className={s.rowHint}>
                            Require confirmation before state writes, formal workflows, or multi-object edits.
                          </p>
                        </div>
                        <div className={s.segPill} role="group" aria-label="Default permission policy">
                          {(
                            [
                              { id: 'confirm' as AgentPermissionMode, label: 'Confirm' },
                              { id: 'read-only' as AgentPermissionMode, label: 'Read-only' },
                              { id: 'workspace' as AgentPermissionMode, label: 'Workspace' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              className={[s.segBtn, settings.permissionMode === opt.id ? s.segBtnOn : ''].join(' ').trim()}
                              aria-pressed={settings.permissionMode === opt.id}
                              onClick={() => setAppSetting('permissionMode', opt.id)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Allow read-only external connectors</p>
                          <p className={s.rowHint}>
                            Permit explicitly attached connectors (e.g. Google Calendar) to be read on demand.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={settings.allowConnectorReads}
                          label="Allow read-only external connectors"
                          onChange={(v) => setAppSetting('allowConnectorReads', v)}
                        />
                      </div>
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-security">
                    <h2 className={s.blockTitle} id="sec-security">
                      Sessions & Security
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>This browser</p>
                          <p className={s.rowHint}>Local profile · preferences and encrypted tokens stay on this machine.</p>
                        </div>
                        <span className={[s.statusPill, s.statusPillOk].join(' ')}>Active now</span>
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>API keys</p>
                          <p className={s.rowHint}>A key is shown once at creation and never again.</p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() =>
                            setNotice('Key issuance needs the API key service; it is not connected in this build.')
                          }
                        >
                          Create key
                        </Button>
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Sign out</p>
                          <p className={s.rowHint}>CHORD identity provider is not connected in local dev mode.</p>
                        </div>
                        <Button size="sm" disabled title="No auth service is connected in this build.">
                          Sign out
                        </Button>
                      </div>
                    </div>
                  </section>
                </>
              ) : null}

              {/* 8. PROFILE */}
              {current === 'profile' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-profile">
                    <h2 className={s.blockTitle} id="sec-profile">
                      Identity
                    </h2>
                    <div className={s.groupCard}>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Display name</p>
                          <p className={s.rowHint}>Name shown in this app only. Empty resets to provider name.</p>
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
                            <Button size="sm" variant="primary" type="submit">
                              Save
                            </Button>
                            <Button size="sm" onClick={() => setEditingName(false)}>
                              Cancel
                            </Button>
                          </form>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => {
                              setDraftName(name === USER.name ? '' : name);
                              setEditingName(true);
                            }}
                          >
                            Edit display name
                          </Button>
                        )}
                      </div>

                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Profile initialization</p>
                          <p className={s.rowHint}>
                            Extract structured profile candidates from public sources with human review.
                          </p>
                        </div>
                        <Link className={s.linkBtn} to={routes.profileInit()} data-profile-init>
                          Initialize profile →
                        </Link>
                      </div>

                      <div className={s.fields}>
                        <Field label="Display name">{name}</Field>
                        <Field label="Username">{USER.username}</Field>
                        <Field label="Email">{USER.email}</Field>
                        <Field label="Account ID">
                          <span className={s.monoVal}>{USER.accountId}</span>
                        </Field>
                        <Field label="Role">{USER.role}</Field>
                        <Field label="Member since">{USER.memberSince}</Field>
                      </div>
                    </div>
                  </section>

                  {settings.showHeatmap ? <ContributionHeatmap events={activityEvents} /> : null}
                </>
              ) : null}

              {/* 9. ENVIRONMENTS */}
              {current === 'environment' ? (
                <section className={s.block} aria-labelledby="sec-env">
                  <h2 className={s.blockTitle} id="sec-env">
                    Connected Resources & Workspaces
                  </h2>
                  <div className={s.groupCard}>
                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Live Integrations</p>
                        <p className={s.rowHint}>
                          {liveIntegrations.items.length} live OAuth connection
                          {liveIntegrations.items.length === 1 ? '' : 's'} active (encrypted local store).
                        </p>
                      </div>
                      <Link className={s.linkBtn} to={routes.connect()}>
                        Open Connect →
                      </Link>
                    </div>

                    <div className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowLabel}>Compute pool</p>
                        <p className={s.rowHint}>
                          {resources.length} machine{resources.length === 1 ? '' : 's'} · {connectedCount} connected
                        </p>
                      </div>
                      <Link className={s.linkBtn} to={routes.computeInstances()}>
                        Instances →
                      </Link>
                    </div>

                    {recentEnv.map((ws) => (
                      <div key={ws.id} className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>{ws.name}</p>
                          <p className={s.rowHint}>
                            Recent workspace · {ws.scope === 'org' ? 'Organisation' : 'Personal'}
                          </p>
                        </div>
                        <Link className={s.linkBtn} to={routes.files(ws.id)}>
                          Files →
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
