import type { Id } from './types';

export const routes = {
  root: () => '/',
  login: () => '/login',
  /* The first-run journey sits outside the shell, like sign-in: no rail, no
     dock. It ends by entering the shell at the overview. */
  onboarding: () => '/onboarding',
  overview: () => '/overview',
  inbox: () => '/inbox',
  inboxItem: (itemId: Id) => `/inbox/${itemId}`,
  recently: () => '/recently',
  calendar: () => '/calendar',
  quemira: () => '/quemira',
  workspace: (wsId: Id) => `/w/${wsId}`,
  thread: (wsId: Id, threadId: Id) => `/w/${wsId}/t/${threadId}`,
  projects: (wsId: Id) => `/w/${wsId}/projects`,
  projectDetail: (wsId: Id, projectId: Id) => `/w/${wsId}/p/${projectId}`,
  files: (wsId: Id) => `/w/${wsId}/files`,
  file: (wsId: Id, fileId: Id) => `/w/${wsId}/files/${fileId}`,
  boards: (wsId: Id) => `/w/${wsId}/boards`,
  board: (wsId: Id, boardId: Id) => `/w/${wsId}/boards/${boardId}`,
  processes: (wsId: Id) => `/w/${wsId}/processes`,
  run: (wsId: Id, runId: Id) => `/w/${wsId}/processes/${runId}`,
  notes: () => '/notes',
  note: (noteId: Id) => `/notes/${noteId}`,
  chat: () => '/chat',
  chatConversation: (conversationId: Id) => `/chat/${conversationId}`,
  artifacts: () => '/artifacts',
  artifactNew: () => '/artifacts/new',
  artifact: (artifactId: Id) => `/artifacts/${artifactId}`,
  coworkers: () => '/coworkers',
  coworkerNew: () => '/coworkers/new',
  coworker: (coworkerId: Id) => `/coworkers/${coworkerId}`,
  /* Skills are global capability modules; materials live per workspace in Files. */
  skills: () => '/skills',
  skill: (skillId: string, tab?: 'overview' | 'try' | 'spec' | 'lineage') =>
    tab && tab !== 'overview'
      ? `/skills/${encodeURIComponent(skillId)}/${tab}`
      : `/skills/${encodeURIComponent(skillId)}`,
  /* User is the person's own surface. Account was renamed, and the old path
     is a redirect — no page keeps the old name. */
  profileInit: () => '/user/profile',
  user: (section: 'identity' | 'preferences' | 'environment' | 'security' = 'identity') =>
    `/user/${section}`,
  settings: (
    section:
      | 'general'
      | 'appearance'
      | 'shortcuts'
      | 'notifications'
      | 'models'
      | 'usage'
      | 'permissions'
      | 'environment' = 'general',
  ) => `/settings/${section}`,
  /* Connect is the integration center: two detail shapes, one per noun. */
  connect: () => '/connect',
  connectDiscover: () => '/connect/discover',
  connectCustom: () => '/connect/custom',
  connectIntegration: (integrationId: Id) => `/connect/i/${integrationId}`,
  connectApp: (appId: Id) => `/connect/apps/${appId}`,
  /* Visual prototype sandbox (outside AppShell, never part of primary nav). */
  preview: () => '/preview',
  previewItem: (slug: string) => `/preview/${slug}`,
  /* Compute v2 (D-050): execution environments first. One pool of backends,
     the Run selection in the middle, machines and history as support. */
  compute: () => '/compute',
  computeSet: (setId: Id) => `/compute/sets/${setId}`,
  computeSetTab: (setId: Id, tab: string) => `/compute/sets/${setId}/${tab}`,
  computeBackends: () => '/compute/backends',
  computeAddBackend: () => '/compute/backends/new',
  computeBackend: (backendId: Id) => `/compute/backends/${backendId}`,
  computeRun: () => '/compute/run',
  computeInstances: () => '/compute/instances',
  computeInstance: (instanceId: Id) => `/compute/instances/${instanceId}`,
  computeActivity: () => '/compute/activity',
  computeWorkload: (workloadId: Id) => `/compute/activity/${workloadId}`,
  computeMarketplace: () => '/compute/marketplace',
  computeListing: (listingId: Id) => `/compute/marketplace/${listingId}`,
};

export type WorkspaceRoom = 'home' | 'projects' | 'files' | 'boards' | 'processes';

/** Which room of a workspace the current path belongs to, if any. An object
    detail path belongs to its room too — switching scope must never carry an
    object tab from workspace A into workspace B. */
export function workspaceRoom(pathname: string): WorkspaceRoom | null {
  /* The room root is a room: /w/:id is the workspace's home, not "no room". */
  if (/^\/w\/[^/]+\/?$/.test(pathname)) return 'home';
  const match = /^\/w\/[^/]+\/(projects|files|boards|processes|t)(?:\/|$)/.exec(pathname);
  if (match?.[1] === 't') return 'home';
  return (match?.[1] as WorkspaceRoom | undefined) ?? null;
}

/** Switching workspace keeps the room. From outside any workspace — Overview,
    Recently, Notes — it lands on the workspace's home: a place needs a front
    door, and the file browser is a cabinet inside it, not the door. From an
    object detail it lands on the room index, which is the only honest target:
    the object does not exist in the other workspace. */
export function switchWorkspace(pathname: string, wsId: Id): string {
  const room = workspaceRoom(pathname);
  if (room === null) return `/w/${wsId}`;
  return room === 'home' ? `/w/${wsId}` : `/w/${wsId}/${room}`;
}
