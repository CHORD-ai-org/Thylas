/**
 * Connect: the catalog of external applications and the connections to them.
 *
 * Two nouns and a rule. A catalog app is something Thylas could integrate with;
 * an integration is a connection a person (or their organisation) has made. The
 * rule is that availability and capability are different facts: an app being in
 * the catalog says nothing about what a connection to it would be allowed to
 * do, and a connection grants only the scopes that were granted — never
 * everything the app can do.
 */

export type AppCategory =
  | 'development'
  | 'productivity'
  | 'storage'
  | 'communication'
  | 'design'
  | 'calendar'
  | 'research';

export type ConnectShelfId =
  | 'google-workspace'
  | 'engineering'
  | 'productivity'
  | 'design-research';

export type ConnectShelfMeta = {
  id: ConnectShelfId;
  title: string;
  subtitle: string;
  defaultLimit: number;
};

/** How real the entry is. `coming-soon` and `unsupported` have no flow to open. */
export type AppTier = 'available' | 'coming-soon' | 'unsupported';

/** How a connection would prove who it is. An authorization method, not a kind. */
export type AuthMethod = 'oauth' | 'api-key' | 'none';

export type Scope = {
  id: string;
  label: string;
  detail: string;
};

export type Capability = {
  id: string;
  label: string;
  /** The granted scope this capability rides on. */
  via: string;
  note?: string;
};

export type CatalogApp = {
  id: string;
  name: string;
  category: AppCategory;
  shelf: ConnectShelfId;
  blurb: string;
  tier: AppTier;
  auth: AuthMethod;
  /** What a connection *would* grant. A connection grants a subset of these. */
  scopes: Scope[];
  docs?: string;
  /** Why the app has no flow, when the tier is not `available`. */
  tierNote?: string;
};

export type Integration = {
  id: string;
  appId: string;
  /** The account on the other side, as the connection reports it. */
  account: string;
  scope: 'personal' | 'org';
  owner: string;
  connected: string;
  /** Sample data only: no runtime exists to touch these apps in this build. */
  lastAccessed?: string;
  /** Scope ids actually granted — a subset of the app's catalog scopes. */
  granted: string[];
  /** What Thylas can do right now, each riding on a granted scope. */
  capabilities: Capability[];
  /** What it cannot do, and which scope would change that. Stated, not hidden. */
  beyond?: string[];
  /** Only where sample data exists; absence is explained in the detail view. */
  activity?: { when: string; text: string }[];
};

export const APP_CATEGORY_LABEL: Record<AppCategory, string> = {
  development: 'Development',
  productivity: 'Productivity',
  storage: 'Storage',
  communication: 'Communication',
  design: 'Design',
  calendar: 'Calendar',
  research: 'Data & research',
};

export const CONNECT_SHELVES: readonly ConnectShelfMeta[] = [
  {
    id: 'google-workspace',
    title: 'Google Workspace',
    subtitle: 'Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.',
    defaultLimit: 6,
  },
  {
    id: 'engineering',
    title: 'Engineering & Developer Tools',
    subtitle: 'Connect repositories, issue trackers, CI workflows, and cloud developer platforms.',
    defaultLimit: 6,
  },
  {
    id: 'productivity',
    title: 'Productivity & Communication',
    subtitle: 'Sync shared knowledge bases, team channels, notes, and cloud folders.',
    defaultLimit: 6,
  },
  {
    id: 'design-research',
    title: 'Design, Research & Media',
    subtitle: 'Bring design files, scholarly corpora, preprints, and visual assets into Thylas.',
    defaultLimit: 6,
  },
] as const;

export const TIER_LABEL: Record<AppTier, string> = {
  available: 'Available to connect',
  'coming-soon': 'Coming soon',
  unsupported: 'Unsupported',
};

export const AUTH_LABEL: Record<AuthMethod, string> = {
  oauth: 'OAuth',
  'api-key': 'API key',
  none: 'No authorization',
};

/* --------------------------------------------------------------------------
   Catalog
   -------------------------------------------------------------------------- */

export const CATALOG: CatalogApp[] = [
  /* ---- Shelf 1: Google Workspace ---- */
  {
    id: 'app-gdrive',
    name: 'Google Drive',
    category: 'storage',
    shelf: 'google-workspace',
    blurb: 'Search, upload, download, and share files.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'drive-read', label: 'Read files', detail: 'Metadata and contents of files the account can open. No creation, no move, no delete.' },
    ],
    docs: 'https://developers.google.com/drive',
  },
  {
    id: 'app-gsheets',
    name: 'Google Sheets',
    category: 'productivity',
    shelf: 'google-workspace',
    blurb: 'Read, write, and format spreadsheets.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'sheets-read', label: 'Read spreadsheets', detail: 'Sheet tabs, ranges, cell values, and formulas in granted workbooks.' },
    ],
    docs: 'https://developers.google.com/sheets',
  },
  {
    id: 'app-gdocs',
    name: 'Google Docs',
    category: 'productivity',
    shelf: 'google-workspace',
    blurb: 'Read, draft, and edit documents.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'docs-read', label: 'Read documents', detail: 'Structured headings, paragraphs, comments, and revisions.' },
    ],
    docs: 'https://developers.google.com/docs',
  },
  {
    id: 'app-gmail',
    name: 'Gmail',
    category: 'communication',
    shelf: 'google-workspace',
    blurb: 'Search, read, draft, and organize emails.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'gmail-read', label: 'Read messages and threads', detail: 'Search and read messages; sending requires explicit confirmation.' },
    ],
    docs: 'https://developers.google.com/gmail',
  },
  {
    id: 'app-gcal',
    name: 'Google Calendar',
    category: 'calendar',
    shelf: 'google-workspace',
    blurb: 'Check availability, inspect schedules, and events.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'events-read', label: 'Read events', detail: 'Event times, titles and locations. No creation, no invitation.' },
    ],
    docs: 'https://developers.google.com/calendar',
  },
  {
    id: 'app-gslides',
    name: 'Google Slides',
    category: 'productivity',
    shelf: 'google-workspace',
    blurb: 'Read, edit, and export presentations.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'slides-read', label: 'Read presentations', detail: 'Slide decks, speaker notes, and thumbnails.' },
    ],
    docs: 'https://developers.google.com/slides',
  },

  /* ---- Shelf 2: Engineering & Developer Tools ---- */
  {
    id: 'app-github',
    name: 'GitHub',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Repositories, issues, pull requests, and CI workflows.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'repo-read', label: 'Read repositories', detail: 'File contents, branches and commit history of repositories the account can read.' },
      { id: 'issues-read', label: 'Read issues and pull requests', detail: 'Titles, bodies, states and comments. No labels, no assignment, no merge.' },
      { id: 'workflow-read', label: 'Read workflow runs', detail: 'Run status and conclusions for repositories the account can read.' },
    ],
    docs: 'https://docs.github.com/rest',
  },
  {
    id: 'app-linear',
    name: 'Linear',
    category: 'productivity',
    shelf: 'engineering',
    blurb: 'Issues, cycles, roadmaps, and project milestones.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'issues-read', label: 'Read issues', detail: 'Issue titles, states and comments across the teams the account belongs to.' },
    ],
  },
  {
    id: 'app-gitlab',
    name: 'GitLab',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Projects and merge requests on gitlab.com or self-hosted.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'read-repo', label: 'Read projects', detail: 'Repository contents and merge request state.' },
    ],
  },
  {
    id: 'app-supabase',
    name: 'Supabase',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Postgres schemas, migrations, edge functions, and logs.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'db-read', label: 'Inspect database metadata', detail: 'Read tables, schemas, migrations, and query logs.' },
    ],
  },
  {
    id: 'app-cloudflare',
    name: 'Cloudflare',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Workers, D1 databases, R2 buckets, and DNS zones.',
    tier: 'available',
    auth: 'api-key',
    scopes: [
      { id: 'workers-read', label: 'Read Workers & bindings', detail: 'Inspect deployments, logs, and storage bindings.' },
    ],
  },
  {
    id: 'app-firebase',
    name: 'Firebase',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Prototype, build, and inspect auth, rules, and hosting.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'firebase-read', label: 'Read project config', detail: 'Inspect apps, Firestore rules, and deployment releases.' },
    ],
  },
  {
    id: 'app-vercel',
    name: 'Vercel',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Preview deployments, domains, and runtime logs.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'deployments-read', label: 'Read deployments', detail: 'Inspect preview URLs, build statuses, and function logs.' },
    ],
  },
  {
    id: 'app-sentry',
    name: 'Sentry',
    category: 'development',
    shelf: 'engineering',
    blurb: 'Error traces, release health, and performance telemetry.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'events-read', label: 'Read error events', detail: 'Stack traces, breadcrumbs, and issue frequency.' },
    ],
  },

  /* ---- Shelf 3: Productivity & Communication ---- */
  {
    id: 'app-notion',
    name: 'Notion',
    category: 'productivity',
    shelf: 'productivity',
    blurb: 'Pages and databases explicitly shared with Thylas.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'pages-read', label: 'Read shared pages', detail: 'Content of pages and databases the account attaches to the connection.' },
    ],
  },
  {
    id: 'app-slack',
    name: 'Slack',
    category: 'communication',
    shelf: 'productivity',
    blurb: 'Channel history and member directory in one workspace.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'history-read', label: 'Read channel history', detail: 'Messages in public channels the bot is a member of.' },
      { id: 'users-read', label: 'Read member directory', detail: 'Names and profile fields of people in the workspace.' },
    ],
  },
  {
    id: 'app-dropbox',
    name: 'Dropbox',
    category: 'storage',
    shelf: 'productivity',
    blurb: 'Files and folders in one Dropbox account.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'files-read', label: 'Read files', detail: "Listing and download of the account's files." },
    ],
  },
  {
    id: 'app-obsidian',
    name: 'Obsidian',
    category: 'productivity',
    shelf: 'productivity',
    blurb: 'Local Markdown vaults, wikilinks, canvases, and bases.',
    tier: 'available',
    auth: 'none',
    scopes: [],
  },
  {
    id: 'app-discord',
    name: 'Discord',
    category: 'communication',
    shelf: 'productivity',
    blurb: 'Community servers, channels, and threads.',
    tier: 'coming-soon',
    auth: 'oauth',
    scopes: [],
    tierNote: 'The connection flow is not written. Listed so the category is honest about what is coming.',
  },
  {
    id: 'app-teams',
    name: 'Microsoft Teams',
    category: 'communication',
    shelf: 'productivity',
    blurb: 'Organisational chat, channels, and meetings.',
    tier: 'unsupported',
    auth: 'oauth',
    scopes: [],
    tierNote: 'No integration is planned. Listed so the boundary is a fact on the page rather than an absence.',
  },

  /* ---- Shelf 4: Design, Research & Media ---- */
  {
    id: 'app-figma',
    name: 'Figma',
    category: 'design',
    shelf: 'design-research',
    blurb: 'Design systems, frames, variables, and components.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'files-read', label: 'Read design files', detail: 'Frame structure and exported images from files the account can open.' },
    ],
  },
  {
    id: 'app-openalex',
    name: 'OpenAlex',
    category: 'research',
    shelf: 'design-research',
    blurb: 'Open catalog of scholarly papers, authors, and institutions.',
    tier: 'available',
    auth: 'none',
    scopes: [],
  },
  {
    id: 'app-arxiv',
    name: 'arXiv',
    category: 'research',
    shelf: 'design-research',
    blurb: 'Preprints, metadata, abstracts, and full-text PDFs.',
    tier: 'available',
    auth: 'none',
    scopes: [],
  },
  {
    id: 'app-canva',
    name: 'Canva',
    category: 'design',
    shelf: 'design-research',
    blurb: 'Decks, brand kits, visual assets, and templates.',
    tier: 'available',
    auth: 'oauth',
    scopes: [
      { id: 'designs-read', label: 'Read designs & brand kits', detail: 'Export previews, comments, and palette guidelines.' },
    ],
  },
];

export function appOf(appId: string | undefined): CatalogApp | undefined {
  return CATALOG.find((a) => a.id === appId);
}

/* --------------------------------------------------------------------------
   Connections (authored samples — the shell says so in one sentence)
   -------------------------------------------------------------------------- */

export const INTEGRATIONS: Integration[] = [
  {
    id: 'int-github',
    appId: 'app-github',
    account: '@ceaserzhao',
    scope: 'personal',
    owner: 'Ceaser Zhao',
    connected: '3w ago',
    lastAccessed: '2h ago',
    granted: ['repo-read', 'issues-read', 'workflow-read'],
    capabilities: [
      { id: 'cap-gh-repos', label: 'Read repositories and their history', via: 'repo-read' },
      { id: 'cap-gh-issues', label: 'Read issues and pull requests', via: 'issues-read' },
      { id: 'cap-gh-runs', label: 'See workflow run status', via: 'workflow-read' },
    ],
    beyond: [
      'Open or merge a pull request — the write scopes were never requested.',
      'Change repository settings or secrets.',
    ],
    activity: [
      { when: '2h ago', text: 'Read 3 files from research/tokenizer-manifest' },
      { when: 'yesterday', text: 'Listed issues in onda/field-map' },
      { when: '4d ago', text: 'Connection re-checked; all scopes still granted' },
    ],
  },
  {
    id: 'int-slack',
    appId: 'app-slack',
    account: 'onda-lab.slack.com',
    scope: 'org',
    owner: 'Onda Lab',
    connected: '2w ago',
    lastAccessed: 'yesterday',
    granted: ['history-read', 'users-read'],
    capabilities: [
      { id: 'cap-slack-history', label: 'Read public channel history', via: 'history-read' },
      { id: 'cap-slack-people', label: 'Look up workspace members', via: 'users-read' },
    ],
    beyond: ['Post a message or start a thread — Thylas never writes to a channel.'],
    activity: [
      { when: 'yesterday', text: 'Read 40 messages from #field-data' },
      { when: '3d ago', text: 'Resolved 6 member names for a run report' },
    ],
  },
  {
    id: 'int-gdrive',
    appId: 'app-gdrive',
    account: 'ceaser@oasis.dev',
    scope: 'personal',
    owner: 'Ceaser Zhao',
    connected: '2w ago',
    lastAccessed: '6h ago',
    granted: ['drive-read'],
    capabilities: [
      { id: 'cap-gd-read', label: 'List and read files', via: 'drive-read' },
    ],
    beyond: ['Upload, move or delete anything — the connection is read-only by decision.'],
  },
  {
    id: 'int-openalex',
    appId: 'app-openalex',
    account: '—',
    scope: 'personal',
    owner: 'Ceaser Zhao',
    connected: '5d ago',
    lastAccessed: '5d ago',
    granted: [],
    capabilities: [
      {
        id: 'cap-oa-search',
        label: 'Search works, authors and institutions',
        via: '—',
        note: 'Public data. There is no account behind this connection, so there is nothing to authorize and nothing to revoke.',
      },
    ],
  },
];

/* --------------------------------------------------------------------------
   Derived views
   -------------------------------------------------------------------------- */

/** The catalog scopes a connection actually holds, in catalog order. */
export function grantedScopes(integration: Integration): Scope[] {
  const app = appOf(integration.appId);
  if (!app) return [];
  return app.scopes.filter((s) => integration.granted.includes(s.id));
}

/** A seed integration with session changes applied: a tombstone is gone. */
export function integrationView(integration: Integration, removed: string[]): Integration | null {
  return removed.includes(integration.id) ? null : integration;
}

export function integrationOf(id: string | undefined, removed: string[] = []): Integration | undefined {
  if (!id) return undefined;
  const found = INTEGRATIONS.find((i) => i.id === id);
  return found && !removed.includes(id) ? found : undefined;
}

export type CatalogFilter = {
  query: string;
  category: AppCategory | 'all';
};

export const EMPTY_CATALOG_FILTER: CatalogFilter = { query: '', category: 'all' };

/** Connected apps do not appear in Discover results: one door per room. */
export function filterCatalog(
  apps: CatalogApp[],
  filter: CatalogFilter,
  connectedAppIds: string[] = [],
): CatalogApp[] {
  const q = filter.query.trim().toLowerCase();
  return apps.filter((a) => {
    if (filter.category !== 'all' && a.category !== filter.category) return false;
    if (connectedAppIds.includes(a.id)) return false;
    if (!q) return true;
    return `${a.name} ${a.blurb} ${APP_CATEGORY_LABEL[a.category]}`.toLowerCase().includes(q);
  });
}

export function catalogByCategory(apps: CatalogApp[]): { category: AppCategory; apps: CatalogApp[] }[] {
  const order: AppCategory[] = ['development', 'productivity', 'storage', 'communication', 'design', 'calendar', 'research'];
  return order
    .map((category) => ({ category, apps: apps.filter((a) => a.category === category) }))
    .filter((g) => g.apps.length > 0);
}

/** Group apps into editorial shelves for the borderless 2-column gallery. */
export function catalogByShelf(
  apps: readonly CatalogApp[],
  query = '',
): Array<{ shelf: ConnectShelfMeta; apps: CatalogApp[] }> {
  const q = query.trim().toLowerCase();
  return CONNECT_SHELVES.map((shelf) => {
    const matched = apps.filter((a) => {
      if (a.shelf !== shelf.id) return false;
      if (!q) return true;
      return `${a.name} ${a.blurb} ${shelf.title}`.toLowerCase().includes(q);
    });
    return { shelf, apps: matched };
  }).filter((g) => g.apps.length > 0);
}
