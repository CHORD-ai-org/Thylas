/**
 * Pure contract & versioned state transitions for SpaceOverview — the minimal
 * local carrier for Purpose Space (MVP-BOUNDARY-SPEC §4.3, M1-4).
 *
 * Pure module: no DOM, no store, no network. Same shape will be written by
 * M2-3's local `space-overview.json` endpoint and any future L2/Steward.
 */

export const MAX_SPACE_REVISIONS = 20;

export type SpaceProvenance = {
  threadId: string;
  messageId: string;
  snapshotId?: string;
  excerpt?: string;
  updatedBy: 'user';
  at: string;
};

export type SpaceWorkItem = {
  id: string;
  text: string;
  status: 'open' | 'done';
  provenance?: SpaceProvenance;
};

export type SpaceOverview = {
  schemaVersion: 1;
  workspaceId: string;
  projectId: string | null;
  version: number;
  updatedAt: string;
  purpose: string;
  currentFocus: string;
  openWork: SpaceWorkItem[];
  nextFocus: string;
  lastProvenance?: SpaceProvenance;
};

export type SpaceRevision = {
  version: number;
  updatedAt: string;
  purpose: string;
  currentFocus: string;
  openWork: SpaceWorkItem[];
  nextFocus: string;
  lastProvenance?: SpaceProvenance;
};

export type SpaceRecord = {
  current: SpaceOverview;
  revisions: SpaceRevision[];
};

export type SpacePatch = Partial<Pick<SpaceOverview, 'purpose' | 'currentFocus' | 'openWork' | 'nextFocus'>>;

export function spaceScopeKey(workspaceId: string, projectId: string | null = null): string {
  return projectId ? `${workspaceId}::${projectId}` : workspaceId;
}

export function emptySpaceOverview(workspaceId: string, projectId: string | null = null): SpaceOverview {
  return {
    schemaVersion: 1,
    workspaceId,
    projectId,
    version: 0,
    updatedAt: new Date(0).toISOString(),
    purpose: '',
    currentFocus: '',
    openWork: [],
    nextFocus: '',
  };
}

function toRevision(overview: SpaceOverview): SpaceRevision {
  return {
    version: overview.version,
    updatedAt: overview.updatedAt,
    purpose: overview.purpose,
    currentFocus: overview.currentFocus,
    openWork: overview.openWork.map((item) => ({ ...item })),
    nextFocus: overview.nextFocus,
    ...(overview.lastProvenance ? { lastProvenance: { ...overview.lastProvenance } } : {}),
  };
}

export function applySpaceUpdate(
  record: SpaceRecord,
  patch: SpacePatch,
  provenance?: SpaceProvenance,
  nowIso = new Date().toISOString(),
): SpaceRecord {
  const prev = record.current;
  const revisions =
    prev.version > 0
      ? [toRevision(prev), ...record.revisions].slice(0, MAX_SPACE_REVISIONS)
      : record.revisions;

  const current: SpaceOverview = {
    ...prev,
    version: prev.version + 1,
    updatedAt: nowIso,
    purpose: patch.purpose ?? prev.purpose,
    currentFocus: patch.currentFocus ?? prev.currentFocus,
    openWork: patch.openWork ?? prev.openWork,
    nextFocus: patch.nextFocus ?? prev.nextFocus,
    ...(provenance ? { lastProvenance: provenance } : prev.lastProvenance ? { lastProvenance: prev.lastProvenance } : {}),
  };

  return { current, revisions };
}

/**
 * Restoring an older version never destroys history — it writes a new forward
 * version containing the old snapshot's fields and preserves prior revisions.
 */
export function restoreSpaceRevision(
  record: SpaceRecord,
  targetVersion: number,
  nowIso = new Date().toISOString(),
): SpaceRecord {
  const target = record.revisions.find((r) => r.version === targetVersion);
  if (!target) return record;
  return applySpaceUpdate(
    record,
    {
      purpose: target.purpose,
      currentFocus: target.currentFocus,
      openWork: target.openWork.map((item) => ({ ...item })),
      nextFocus: target.nextFocus,
    },
    target.lastProvenance,
    nowIso,
  );
}

export function serializeSpaceOverview(overview: SpaceOverview): string {
  const lines: string[] = [`Purpose Space (v${overview.version})`];
  if (overview.purpose.trim()) lines.push(`Purpose: ${overview.purpose.trim()}`);
  if (overview.currentFocus.trim()) lines.push(`Current Focus: ${overview.currentFocus.trim()}`);
  if (overview.openWork.length > 0) {
    lines.push('Open Work:');
    for (const item of overview.openWork) {
      lines.push(`- [${item.status === 'done' ? 'x' : ' '}] ${item.text}`);
    }
  }
  if (overview.nextFocus.trim()) lines.push(`Next Focus: ${overview.nextFocus.trim()}`);
  return lines.join('\n');
}

export function isSpaceOverview(value: unknown): value is SpaceOverview {
  if (typeof value !== 'object' || value === null) return false;
  const o = value as Partial<SpaceOverview>;
  return (
    o.schemaVersion === 1 &&
    typeof o.workspaceId === 'string' &&
    (o.projectId === null || typeof o.projectId === 'string') &&
    typeof o.version === 'number' &&
    Number.isFinite(o.version) &&
    o.version >= 0 &&
    typeof o.updatedAt === 'string' &&
    typeof o.purpose === 'string' &&
    typeof o.currentFocus === 'string' &&
    typeof o.nextFocus === 'string' &&
    Array.isArray(o.openWork) &&
    o.openWork.every(
      (item) =>
        typeof item?.id === 'string' &&
        typeof item.text === 'string' &&
        (item.status === 'open' || item.status === 'done'),
    )
  );
}
