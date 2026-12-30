import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { approximateRecentTimestamp, type ActivityEvent } from '../../lib/activity-heatmap';
import { routes } from '../../lib/routes';
import { modelMetaOf, modelSelectionKey, providerMetaOf } from '../../lib/models';
import { THEME_LABEL } from '../../lib/theme';
import { RECENT, USER } from '../../data/mock';
import { recent } from '../../data/selectors';
import type { Workspace } from '../../data/types';
import {
  applyAiStatus,
  chooseAiModel,
  refreshAiStatus,
  togglePinModel,
  useAiProbing,
  useAiSelection,
  useAiStatus,
  usePinnedModels,
} from '../../state/ai';
import { setServerDefaultModel, testProviderConnection } from '../../services/ai/client';
import type { AiTestResult } from '../../lib/ai';
import { useChat } from '../../state/chat';
import { instancesView, useCompute } from '../../state/compute';
import { coworkersLog, coworkersView, useCoworkers } from '../../state/coworkers';
import { useLiveIntegrations } from '../../state/integrations';
import { listNotes, useNotes } from '../../state/notes';
import {
  resetAppSettings,
  setAppSetting,
  useAppSettings,
  type AgentPermissionMode,
  type InterfaceLayoutMode,
  type QueuedMessageMode,
  type SendMessageKey,
} from '../../state/settings';
import { pushToast } from '../../state/toast';
import { displayNameOf, prefsOf, setPref, useUser, type Landing } from '../../state/user';
import { useWorkspaces, workspaceAccentOf } from '../../state/workspaces';
import {
  IconCheck,
  IconClose,
  IconFolder,
  IconSearch,
  IconSettings,
} from '../../components/icons';
import { ContributionHeatmap } from '../../components/ContributionHeatmap';
import { ProviderBrandIcon } from '../../components/ProviderBrandIcon';
import { Button, EmptyState, SelectMenu } from '../../components/ui';
import { ProviderConfigPanel } from './ProviderConfigPanel';
import s from './settings.module.css';

type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'shortcuts'
  | 'notifications'
  | 'models'
  | 'usage'
  | 'permissions'
  | 'environment';

type NavEntry = {
  id: SettingsSectionId;
  label: string;
  group: 'preferences' | 'agent' | 'system';
};

const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'general', label: 'General', group: 'preferences' },
  { id: 'appearance', label: 'Appearance', group: 'preferences' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', group: 'preferences' },
  { id: 'notifications', label: 'Notifications', group: 'preferences' },
  { id: 'models', label: 'Models', group: 'agent' },
  { id: 'usage', label: 'Usage', group: 'agent' },
  { id: 'permissions', label: 'Permissions', group: 'agent' },
  { id: 'environment', label: 'Environments', group: 'system' },
];

const SECTION_META: Record<SettingsSectionId, { title: string; sub: string }> = {
  general: {
    title: 'General',
    sub: 'Configure your interface layout, chat input, application behavior, and workspace defaults.',
  },
  appearance: {
    title: 'Appearance',
    sub: 'Customize color palette, row density, and visual telemetry across workspaces.',
  },
  shortcuts: {
    title: 'Keyboard Shortcuts',
    sub: 'Global navigation, composer, and overlay shortcuts active across Thylas.',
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
    sub: 'Plan allowances, local storage footprint, and your 52-week workspace activity.',
  },
  permissions: {
    title: 'Permissions & Security',
    sub: 'Control Coworker action gates, connector read policies, and active browser sessions.',
  },
  environment: {
    title: 'Environments',
    sub: 'Connected live integrations, compute pool status, and recent workspaces.',
  },
};

function resolveSection(raw: string | undefined): SettingsSectionId {
  if (raw === 'preferences') return 'appearance';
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
  { title: 'App version & Reset defaults', hint: 'Inspect build version or reset settings to defaults.', section: 'general', sectionLabel: 'General' },
  { title: 'Theme (Black / Warm paper / White)', hint: 'Switch color palette with live miniature previews.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Row density', hint: 'Toggle between Comfortable and Compact list density.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Contribution heatmap', hint: 'Show 52-week GitHub-style activity heatmap.', section: 'appearance', sectionLabel: 'Appearance' },
  { title: 'Keyboard Shortcuts', hint: 'Command palette, dock toggle, composer send, and list navigation.', section: 'shortcuts', sectionLabel: 'Keyboard Shortcuts' },
  { title: 'Notification preferences', hint: 'Needs-input alerts, completed runs, and weekly digests.', section: 'notifications', sectionLabel: 'Notifications' },
  { title: 'Default AI provider & model', hint: 'Configure API keys, endpoints, and models for DeepSeek, OpenAI, Anthropic, OpenRouter, Kimi, or Google Gemini.', section: 'models', sectionLabel: 'Models' },
  { title: 'Plan, credits & storage', hint: 'Monthly usage meters and 52-week workspace activity.', section: 'usage', sectionLabel: 'Usage' },
  { title: 'Agent action confirmation gate', hint: 'Require human approval before writes, workflows, or cross-object edits.', section: 'permissions', sectionLabel: 'Permissions' },
  { title: 'Sessions & API keys', hint: 'Active browser session and CHORD identity provider status.', section: 'permissions', sectionLabel: 'Permissions' },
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

export function SettingsPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const settings = useAppSettings();
  const workspaces = useWorkspaces();
  const chat = useChat();
  const aiStatus = useAiStatus();
  const aiSelection = useAiSelection();
  const aiProbing = useAiProbing();
  const pinnedModels = usePinnedModels();
  const liveIntegrations = useLiveIntegrations();
  useNotes();
  useCoworkers();
  useCompute();

  const resources = instancesView();
  const prefs = prefsOf(user);
  const current = resolveSection(section);
  const name = displayNameOf(user, USER.name);

  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [searchCursor, setSearchCursor] = useState(0);
  const [showAllWs, setShowAllWs] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedProvider, setExpandedProvider] = useState<string | null>(null);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [providerTestResults, setProviderTestResults] = useState<Record<string, AiTestResult>>({});
  const [heroTesting, setHeroTesting] = useState(false);

  const runProviderTest = async (providerId: string, model?: string) => {
    setTestingProvider(providerId);
    try {
      const result = await testProviderConnection({ provider: providerId, model });
      setProviderTestResults((prev) => ({ ...prev, [providerId]: result }));
      pushToast({
        message: result.ok
          ? `${providerMetaOf(providerId).shortLabel} connected (${result.ms} ms)`
          : result.message,
        tone: result.ok ? 'ok' : 'warn',
      });
      return result;
    } finally {
      setTestingProvider((cur) => (cur === providerId ? null : cur));
    }
  };

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--h-row',
      prefs.density === 'compact' ? '26px' : '32px',
    );
  }, [prefs.density]);

  useEffect(() => {
    document.documentElement.dataset.layout = settings.interfaceLayout;
  }, [settings.interfaceLayout]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [current]);

  /* `/` focuses settings search; `Esc` clears search or exits settings cleanly. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (e.key === '/' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => searchInputRef.current?.focus());
      } else if (e.key === 'Escape' && !inEditable) {
        if (search) setSearch('');
        else navigate(routes.overview());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [search, navigate]);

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

  useEffect(() => {
    setSearchCursor(0);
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

  const goSection = (id: SettingsSectionId) => {
    setSearch('');
    setNotice(null);
    navigate(routes.settings(id));
  };

  const meta = SECTION_META[current];

  const workspaceSelectOptions = [
    { value: '', label: 'None set' },
    ...workspaces.map((ws) => ({ value: ws.id, label: ws.name })),
  ];

  const configuredProvidersCount = (aiStatus?.providers ?? []).filter((p) => p.configured).length;

  return (
    <div className={s.studio} data-settings-studio>
      {/* Left Settings Sidebar */}
      <aside className={s.sidebar} aria-label="Settings navigation">
        <div className={s.searchWrap}>
          <div className={s.searchBox}>
            <IconSearch size={14} />
            <input
              ref={searchInputRef}
              type="text"
              role="searchbox"
              className={s.searchInput}
              placeholder="Search settings"
              aria-label="Search settings"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearch('');
                  e.currentTarget.blur();
                } else if (searchMatches.length > 0 && e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchCursor((c) => (c + 1) % searchMatches.length);
                } else if (searchMatches.length > 0 && e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchCursor((c) => (c - 1 + searchMatches.length) % searchMatches.length);
                } else if (searchMatches.length > 0 && e.key === 'Enter') {
                  e.preventDefault();
                  const hit = searchMatches[searchCursor];
                  if (hit) goSection(hit.section);
                }
              }}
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
            ) : (
              <kbd className={s.searchHintKey} aria-hidden>
                /
              </kbd>
            )}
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
                    {entry.id === 'models' && configuredProvidersCount > 0 ? (
                      <span className={s.navBadge}>{configuredProvidersCount}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Workspaces quick settings */}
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

        {/* Pinned bottom user profile card — jumps to dedicated User Profile page */}
        <div className={s.sidebarFoot}>
          <button
            type="button"
            className={s.userFootBtn}
            onClick={() => navigate(routes.user('identity'))}
            title="Open User Profile"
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
      <main ref={mainRef} className={s.main} data-scroll-region="settings">
        <div className={s.closeBar}>
          <button
            type="button"
            className={s.closeBtn}
            aria-label="Close settings (Esc)"
            title="Close settings (Esc)"
            onClick={() => navigate(routes.overview())}
            data-settings-close
          >
            <IconClose size={16} />
          </button>
        </div>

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
                  {searchMatches.map((item, idx) => (
                    <button
                      key={`${item.section}-${item.title}`}
                      type="button"
                      className={[
                        s.searchResultRow,
                        idx === searchCursor ? s.searchResultRowActive : '',
                      ]
                        .join(' ')
                        .trim()}
                      onMouseEnter={() => setSearchCursor(idx)}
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

              {/* 1. GENERAL */}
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
                          <p className={s.rowHint}>
                            Choose which key sends a message in the chat composer (live).
                          </p>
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
                                onClick={() => {
                                  setAppSetting('sendKey', opt.id);
                                  pushToast({
                                    message: `Composer send key set to ${opt.label}`,
                                    tone: 'plain',
                                  });
                                }}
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
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>App version</p>
                          <p className={s.rowHint}>Local encrypted connector store + browser envelope</p>
                        </div>
                        <span className={s.monoVal}>0.1.0</span>
                      </div>
                      <div className={s.row}>
                        <div className={s.rowText}>
                          <p className={s.rowLabel}>Reset Studio preferences</p>
                          <p className={s.rowHint}>Restore layout, composer, and toggle switches to defaults.</p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => {
                            resetAppSettings();
                            pushToast({ message: 'Settings reset to defaults', tone: 'plain' });
                          }}
                          data-settings-reset
                        >
                          Reset defaults
                        </Button>
                      </div>
                    </div>
                  </section>
                </>
              ) : null}

              {/* 2. APPEARANCE (Tactile miniature visual theme cards) */}
              {current === 'appearance' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-theme" data-pref-theme>
                    <h2 className={s.blockTitle} id="sec-theme">
                      Color Theme
                    </h2>
                    <div className={s.themeGrid} role="radiogroup" aria-label="Theme">
                      {(['dark', 'warm', 'light'] as const).map((value) => {
                        const selected = prefs.theme === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={[s.themeCard, selected ? s.themeCardOn : ''].join(' ').trim()}
                            onClick={() => setPref('theme', value)}
                            data-theme-option={value}
                          >
                            <span className={s.themePreview} data-preview={value} aria-hidden>
                              <span className={s.themePreviewRail}>
                                <span className={s.themeLine} style={{ width: '80%' }} />
                                <span className={s.themeLine} style={{ width: '60%' }} />
                                <span className={s.themeLine} style={{ width: '70%' }} />
                              </span>
                              <span className={s.themePreviewBody}>
                                <span className={s.themeAccentBar} />
                                <span className={s.themeLine} style={{ width: '85%' }} />
                                <span className={s.themeLine} style={{ width: '62%' }} />
                              </span>
                            </span>
                            <span className={s.themeCardFoot}>
                              <span className={s.themeCardName}>{THEME_LABEL[value]}</span>
                              {selected ? (
                                <span className={s.themeCardCheck} aria-hidden>
                                  <IconCheck size={10} />
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className={s.block} aria-labelledby="sec-display">
                    <h2 className={s.blockTitle} id="sec-display">
                      Display & Density
                    </h2>
                    <div className={s.groupCard}>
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
                </>
              ) : null}

              {/* 3. KEYBOARD SHORTCUTS */}
              {current === 'shortcuts' ? (
                <>
                  <section className={s.block} aria-labelledby="sec-sc-global">
                    <h2 className={s.blockTitle} id="sec-sc-global">
                      Global
                    </h2>
                    <div className={s.groupCard}>
                      {[
                        { label: 'Command palette (Search & Jump)', keys: ['Ctrl', 'K'] },
                        { label: 'Switch AI model', keys: ['Ctrl', 'Shift', 'M'] },
                        { label: 'Toggle sidebar', keys: ['Ctrl', 'B'] },
                        { label: 'Open Settings', keys: ['Ctrl', ','] },
                        { label: 'Toggle Chat Dock', keys: ['Ctrl', 'J'] },
                        { label: 'Focus Settings search', keys: ['/'] },
                        { label: 'Dismiss menu, drawer, or Settings', keys: ['Esc'] },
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

                  <section className={s.block} aria-labelledby="sec-sc-composer">
                    <h2 className={s.blockTitle} id="sec-sc-composer">
                      Composer & Lists
                    </h2>
                    <div className={s.groupCard}>
                      {[
                        {
                          label: 'Send message in Composer',
                          keys: settings.sendKey === 'enter' ? ['Enter'] : ['Ctrl', 'Enter'],
                        },
                        { label: 'Insert newline in Composer', keys: ['Shift', 'Enter'] },
                        { label: 'Bind workspace object or command', keys: ['@', '/'] },
                        { label: 'Navigate rows in Recently', keys: ['J', 'K'] },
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
                </>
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

              {/* 5. MODELS — Model Studio */}
              {current === 'models' ? (
                <>
                  {/* Active Default Model Hero Card */}
                  <section className={s.block} aria-labelledby="sec-active-model">
                    <h2 className={s.blockTitle} id="sec-active-model">
                      Active Default Model
                    </h2>
                    {(() => {
                      const activeMeta = aiSelection
                        ? modelMetaOf(aiSelection.provider, aiSelection.model)
                        : aiStatus?.model
                          ? modelMetaOf(aiStatus.default?.provider ?? 'deepseek', aiStatus.model)
                          : null;
                      const activeProviderMeta = activeMeta
                        ? providerMetaOf(activeMeta.provider)
                        : null;
                      const isOnline = aiStatus !== null;
                      const isConfigured = Boolean(aiStatus?.configured);

                      return (
                        <div className={s.modelHero} data-active-model-hero>
                          <div className={s.modelHeroMain}>
                            <ProviderBrandIcon
                              provider={activeMeta?.provider ?? null}
                              size={22}
                              framed
                              tone={isConfigured ? 'brand' : 'mono'}
                            />
                            <div className={s.modelHeroCopy}>
                              <div className={s.modelHeroTitleRow}>
                                <span className={s.modelHeroName}>
                                  {activeMeta
                                    ? activeMeta.displayName
                                    : isOnline
                                      ? 'No default model configured'
                                      : 'Local AI endpoint offline'}
                                </span>
                                {activeMeta && activeMeta.tier !== 'balanced' ? (
                                  <span className={s.modelTierPill} data-tier={activeMeta.tier}>
                                    {activeMeta.tierLabel}
                                  </span>
                                ) : null}
                                {activeMeta?.contextLabel ? (
                                  <span className={s.modelCtxBadge}>{activeMeta.contextLabel}</span>
                                ) : null}
                              </div>
                              <p className={s.modelHeroSub}>
                                {activeMeta
                                  ? `${activeProviderMeta?.label ?? activeMeta.provider} · ${activeMeta.tagline}`
                                  : isOnline
                                  ? 'Add an API key on any provider card below to enable live models.'
                                  : 'Could not reach /api/ai/status. Start the local dev server to enable live models.'}
                              </p>
                              {activeMeta ? (
                                <span className={s.modelHeroId}>{activeMeta.key}</span>
                              ) : null}
                            </div>
                          </div>

                          <div className={s.modelHeroSide}>
                            <span
                              className={[
                                s.statusPill,
                                isConfigured ? s.statusPillOk : '',
                              ]
                                .join(' ')
                                .trim()}
                            >
                              {isConfigured
                                ? `${configuredProvidersCount} provider${configuredProvidersCount === 1 ? '' : 's'} ready`
                                : isOnline
                                  ? 'No keys set'
                                  : 'Offline'}
                            </span>
                            {activeMeta && isConfigured ? (
                              <Button
                                size="sm"
                                disabled={heroTesting}
                                onClick={() => {
                                  setHeroTesting(true);
                                  void runProviderTest(activeMeta.provider, activeMeta.model).finally(
                                    () => setHeroTesting(false),
                                  );
                                }}
                                data-models-test-active
                              >
                                {heroTesting ? 'Testing…' : 'Test active'}
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              disabled={aiProbing}
                              onClick={() => {
                                void refreshAiStatus().then((res) => {
                                  const ready = (res?.providers ?? []).filter((p) => p.configured).length;
                                  pushToast({
                                    message: res
                                      ? ready > 0
                                        ? `${ready} provider${ready === 1 ? '' : 's'} ready`
                                        : 'Endpoint reachable — no API keys configured'
                                      : 'Local AI endpoint unreachable',
                                    tone: res && ready > 0 ? 'ok' : 'warn',
                                  });
                                });
                              }}
                              data-models-reprobe
                            >
                              {aiProbing ? 'Probing…' : 'Re-probe'}
                            </Button>
                          </div>
                        </div>
                      );
                    })()}
                  </section>

                  {/* Providers & Selectable Model Cards */}
                  <section className={s.block} aria-labelledby="sec-models">
                    <div className={s.modelSecHead}>
                      <h2 className={s.blockTitle} id="sec-models">
                        Providers &amp; Catalog
                      </h2>
                      <span className={s.modelShortcutHint}>
                        Quick switch anywhere with <kbd className={s.kbd}>Ctrl</kbd>{' '}
                        <kbd className={s.kbd}>Shift</kbd> <kbd className={s.kbd}>M</kbd>
                      </span>
                    </div>

                    {!aiStatus ? (
                      <div className={s.groupCard}>
                        <div className={s.row}>
                          <div className={s.rowText}>
                            <p className={s.rowLabel}>Waiting for local AI server</p>
                            <p className={s.rowHint}>
                              Run <code>npm run dev</code> to configure provider API keys, custom endpoints,
                              and models right here — or set variables like <code>DEEPSEEK_API_KEY</code>,{' '}
                              <code>OPENAI_API_KEY</code>, <code>ANTHROPIC_API_KEY</code>, and{' '}
                              <code>GEMINI_API_KEY</code> in <code>.env.local</code>.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className={s.providerStack}>
                        {[...(aiStatus.providers ?? [])]
                          .sort((a, b) => Number(b.configured) - Number(a.configured))
                          .map((provider) => {
                            const pMeta = providerMetaOf(provider.id, provider.label);
                            const isExpanded = expandedProvider === provider.id;
                            const isTesting = testingProvider === provider.id;
                            const lastTest = providerTestResults[provider.id];
                            const sourceLabel = provider.configured
                              ? provider.source === 'runtime'
                                ? 'Saved'
                                : '.env.local'
                              : null;

                            return (
                              <div
                                key={provider.id}
                                className={[
                                  s.providerCard,
                                  !provider.configured && !isExpanded ? s.providerCardMuted : '',
                                ]
                                  .join(' ')
                                  .trim()}
                                data-provider-card={provider.id}
                              >
                                <div className={s.providerCardHead}>
                                  <div className={s.providerIdentity}>
                                    <ProviderBrandIcon
                                      provider={provider.id}
                                      size={16}
                                      framed
                                      tone={provider.configured ? 'brand' : 'mono'}
                                    />
                                    <div className={s.providerHeadText}>
                                      <div className={s.providerNameRow}>
                                        <span className={s.providerName}>{pMeta.label}</span>
                                        {sourceLabel ? (
                                          <span className={s.sourceTag}>{sourceLabel}</span>
                                        ) : null}
                                        {provider.configured && provider.keyHint ? (
                                          <code className={s.keyHintCode}>{provider.keyHint}</code>
                                        ) : null}
                                      </div>
                                      <span className={s.providerTagline}>{pMeta.tagline}</span>
                                    </div>
                                  </div>

                                  <div className={s.providerHeadRight}>
                                    {!provider.configured ? (
                                      <code className={s.envCode}>{provider.keyEnv ?? pMeta.keyEnv}</code>
                                    ) : null}
                                    {lastTest ? (
                                      <span
                                        className={[
                                          s.statusPill,
                                          lastTest.ok ? s.statusPillOk : s.statusPillErr,
                                        ].join(' ')}
                                        title={lastTest.ok ? `Replied: ${lastTest.reply ?? 'OK'}` : lastTest.message}
                                        data-provider-latency={provider.id}
                                      >
                                        {lastTest.ok ? `${lastTest.ms} ms` : 'Failed'}
                                      </span>
                                    ) : (
                                      <span
                                        className={[
                                          s.statusPill,
                                          provider.configured ? s.statusPillOk : '',
                                        ]
                                          .join(' ')
                                          .trim()}
                                      >
                                        {provider.configured ? 'Ready' : 'Not set'}
                                      </span>
                                    )}
                                    {provider.configured ? (
                                      <Button
                                        size="sm"
                                        disabled={isTesting}
                                        onClick={() => void runProviderTest(provider.id, provider.defaultModel)}
                                        data-provider-test={provider.id}
                                      >
                                        {isTesting ? 'Testing…' : 'Test'}
                                      </Button>
                                    ) : null}
                                    <Button
                                      size="sm"
                                      variant={isExpanded ? 'primary' : undefined}
                                      onClick={() =>
                                        setExpandedProvider((cur) =>
                                          cur === provider.id ? null : provider.id,
                                        )
                                      }
                                      data-provider-configure={provider.id}
                                    >
                                      {isExpanded ? 'Close' : provider.configured ? 'Edit' : 'Configure'}
                                    </Button>
                                  </div>
                                </div>

                                {lastTest && !lastTest.ok && !isExpanded ? (
                                  <div className={s.providerInlineErr} role="alert">
                                    {lastTest.message}
                                  </div>
                                ) : null}

                                {isExpanded ? (
                                  <ProviderConfigPanel
                                    key={`${provider.id}-${provider.source ?? 'none'}-${provider.models.join(',')}-${provider.baseUrl ?? ''}`}
                                    provider={provider}
                                    onStatusUpdated={(next) => applyAiStatus(next)}
                                    onClose={() => setExpandedProvider(null)}
                                    onToast={(message, tone) => pushToast({ message, tone })}
                                    onTestResult={(res) =>
                                      setProviderTestResults((prev) => ({
                                        ...prev,
                                        [provider.id]: res,
                                      }))
                                    }
                                  />
                                ) : null}

                                <div className={s.modelCardGrid}>
                                  {provider.models.map((modelId) => {
                                    const mMeta = modelMetaOf(provider.id, modelId);
                                    const sel = { provider: provider.id, model: modelId };
                                    const selected =
                                      aiSelection?.provider === provider.id &&
                                      aiSelection?.model === modelId;
                                    const pinned = pinnedModels.includes(modelSelectionKey(sel));

                                    return (
                                      <div
                                        key={modelId}
                                        className={[
                                          s.modelOptionCard,
                                          selected ? s.modelOptionCardOn : '',
                                          !provider.configured ? s.modelOptionCardDisabled : '',
                                        ]
                                          .join(' ')
                                          .trim()}
                                      >
                                        <button
                                          type="button"
                                          disabled={!provider.configured}
                                          className={s.modelOptionMain}
                                          data-settings-model={mMeta.key}
                                          onClick={() => {
                                            chooseAiModel(sel);
                                            void setServerDefaultModel(sel).then((res) => {
                                              if (res.ok) applyAiStatus(res.status);
                                            });
                                            pushToast({
                                              message: `Default model set to ${mMeta.displayName}`,
                                              detail: mMeta.key,
                                              tone: 'ok',
                                            });
                                          }}
                                        >
                                          <div className={s.modelOptionTop}>
                                            <span className={s.modelOptionName}>{mMeta.displayName}</span>
                                            {mMeta.tier !== 'balanced' ? (
                                              <span className={s.modelTierPill} data-tier={mMeta.tier}>
                                                {mMeta.tierLabel}
                                              </span>
                                            ) : null}
                                            {selected ? (
                                              <span className={s.modelOptionCheck} aria-hidden>
                                                <IconCheck size={12} />
                                              </span>
                                            ) : null}
                                          </div>
                                          <span className={s.modelOptionTagline}>{mMeta.tagline}</span>
                                          <div className={s.modelOptionFoot}>
                                            <span className={s.modelOptionRaw}>{modelId}</span>
                                            {mMeta.contextLabel ? (
                                              <span className={s.modelCtxBadge}>{mMeta.contextLabel}</span>
                                            ) : null}
                                          </div>
                                        </button>

                                        {provider.configured ? (
                                          <button
                                            type="button"
                                            className={[
                                              s.modelPinBtn,
                                              pinned ? s.modelPinBtnOn : '',
                                            ]
                                              .join(' ')
                                              .trim()}
                                            aria-label={
                                              pinned
                                                ? `Unpin ${mMeta.displayName}`
                                                : `Pin ${mMeta.displayName}`
                                            }
                                            title={pinned ? 'Pinned in quick picker' : 'Pin to quick picker'}
                                            onClick={() => {
                                              const nowPinned = togglePinModel(sel);
                                              pushToast({
                                                message: nowPinned
                                                  ? `Pinned ${mMeta.displayName}`
                                                  : `Unpinned ${mMeta.displayName}`,
                                                tone: 'plain',
                                              });
                                            }}
                                          >
                                            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
                                              <path
                                                d="m8 2.2 1.72 3.5 3.86.56-2.79 2.72.66 3.84L8 11l-3.45 1.82.66-3.84L2.42 6.26l3.86-.56L8 2.2Z"
                                                fill={pinned ? 'currentColor' : 'none'}
                                                stroke="currentColor"
                                                strokeWidth="1.25"
                                                strokeLinejoin="round"
                                              />
                                            </svg>
                                          </button>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </section>
                </>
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
                          <p className={s.rowHint}>
                            500 credits / month · 10 GB storage · {workspaces.length} workspaces
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() =>
                            setNotice(
                              'Plan changes happen at the billing provider; no billing provider is connected in this build.',
                            )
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
                          <p className={s.rowHint}>
                            Local profile · preferences and encrypted tokens stay on this machine.
                          </p>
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

              {/* 8. ENVIRONMENTS */}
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
