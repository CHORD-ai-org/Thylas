/**
 * Skills store (REPO-PLAN P0). The OFFICIAL catalog is vendored from the
 * upstream chord-ai-skills repo (`src/data/skills-catalog.json`, refreshed by
 * `scripts/sync-skills-catalog.mjs`) and never written locally. This store
 * holds only user state: my skills (created or imported) and the local
 * enable/disable choice for official entries. A blocked skill is locked off —
 * its status says why (interaction contract: no fake switches).
 */
import { useSyncExternalStore } from 'react';
import catalog from '../data/skills-catalog.json';

const KEY = 'thylas:skills:v1';

export type MineSkill = {
  id: string;
  name: string;
  description: string;
  category: string;
  source: 'mine';
  enabled: boolean;
  /** Optional enriched contract fields (backward-compatible with v2 storage). */
  inputs?: string;
  outputs?: string;
  failsWhen?: string;
  verify?: string;
  body?: string;
  forkedFrom?: { name: string; repo?: string; commit?: string };
  updatedAt?: number;
};

export type ResolvedSkill =
  | { kind: 'official'; skill: OfficialSkill }
  | { kind: 'mine'; skill: MineSkill };

export type SkillsState = {
  version: 2;
  mine: MineSkill[];
  /** Official skill name → local on/off. Absent = on (blocked is always off). */
  enabled: Record<string, boolean>;
};

export type OfficialSkill = (typeof catalog.skills)[number];

export const CATALOG_SKILLS: OfficialSkill[] = catalog.skills;
export const CATALOG_CATEGORIES = catalog.categories;
export const CATALOG_META = { repo: catalog.repo, commit: catalog.commit, fetchedAt: catalog.fetchedAt };

export function repoUrlFor(path: string): string {
  return `https://github.com/${catalog.repo}/blob/main/${path}`;
}

export function categoryLabelFor(categoryId: string): string {
  return CATALOG_CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

export function findSkillById(
  idOrName: string,
  state: SkillsState = snapshot,
): ResolvedSkill | null {
  let decoded = idOrName;
  try {
    decoded = decodeURIComponent(idOrName);
  } catch {
    /* keep raw string */
  }
  const mine = state.mine.find((x) => x.id === decoded);
  if (mine) return { kind: 'mine', skill: mine };
  const official = CATALOG_SKILLS.find((x) => x.name === decoded);
  if (official) return { kind: 'official', skill: official };
  return null;
}

const EMPTY: SkillsState = { version: 2, mine: [], enabled: {} };

function read(): SkillsState {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<SkillsState> & {
      skills?: { id?: string; source?: string; name?: string; description?: string; category?: string }[];
    };
    if (parsed.version === 2) {
      return {
        version: 2,
        mine: Array.isArray(parsed.mine) ? parsed.mine.filter((s): s is MineSkill => typeof s?.id === 'string') : [],
        enabled: parsed.enabled && typeof parsed.enabled === 'object' ? parsed.enabled : {},
      };
    }
    /* v1 stored a mixed list with seeded samples; keep only what the user made. */
    if (Array.isArray(parsed.skills)) {
      const mine: MineSkill[] = parsed.skills
        .filter((x) => x.source === 'mine' && typeof x.id === 'string')
        .map((x) => ({
          id: x.id ?? '',
          name: x.name ?? '',
          description: x.description ?? '',
          category: x.category ?? '我的',
          source: 'mine' as const,
          enabled: true,
        }));
      return { version: 2, mine, enabled: {} };
    }
    return EMPTY;
  } catch {
    return EMPTY;
  }
}

let snapshot: SkillsState = read();
const listeners = new Set<() => void>();

function commit(next: SkillsState): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* quota: the session keeps working in memory */
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSkills(): SkillsState {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

/** Non-React read (scripts, tests). */
export function skillsView(): SkillsState {
  return snapshot;
}

export function isOfficialEnabled(skill: { name: string; status: string }, state: SkillsState = snapshot): boolean {
  if (skill.status === 'blocked') return false;
  return state.enabled[skill.name] ?? true;
}

export function toggleOfficial(name: string): void {
  const skill = CATALOG_SKILLS.find((s) => s.name === name);
  if (!skill || skill.status === 'blocked') return;
  commit({ ...snapshot, enabled: { ...snapshot.enabled, [name]: !isOfficialEnabled(skill, snapshot) } });
}

export function setAllEnabled(enabled: boolean): void {
  commit({
    ...snapshot,
    enabled: Object.fromEntries(CATALOG_SKILLS.map((s) => [s.name, enabled && s.status !== 'blocked'])),
    mine: snapshot.mine.map((s) => ({ ...s, enabled })),
  });
}

export function toggleMine(id: string): void {
  commit({ ...snapshot, mine: snapshot.mine.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)) });
}

export function createSkill(input: {
  name: string;
  description?: string;
  category?: string;
  inputs?: string;
  outputs?: string;
  failsWhen?: string;
  verify?: string;
  body?: string;
  forkedFrom?: { name: string; repo?: string; commit?: string };
}): MineSkill {
  const name = input.name.trim() || 'Untitled skill';
  const skill: MineSkill = {
    id: `sk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: (input.description ?? '').trim().slice(0, 240),
    category: (input.category ?? '').trim().slice(0, 40) || '我的',
    source: 'mine',
    enabled: true,
    ...(input.inputs !== undefined ? { inputs: input.inputs } : {}),
    ...(input.outputs !== undefined ? { outputs: input.outputs } : {}),
    ...(input.failsWhen !== undefined ? { failsWhen: input.failsWhen } : {}),
    ...(input.verify !== undefined ? { verify: input.verify } : {}),
    ...(input.body !== undefined ? { body: input.body } : {}),
    ...(input.forkedFrom ? { forkedFrom: input.forkedFrom } : {}),
    updatedAt: Date.now(),
  };
  commit({ ...snapshot, mine: [skill, ...snapshot.mine] });
  return skill;
}

export function forkOfficialSkill(name: string, body = ''): MineSkill | null {
  const source = CATALOG_SKILLS.find((s) => s.name === name);
  if (!source) return null;
  return createSkill({
    name: `${source.name}-custom`,
    description: source.description,
    category: source.category,
    inputs: source.inputs,
    outputs: source.outputs,
    failsWhen: source.failsWhen,
    verify: source.verify,
    body: body.trim(),
    forkedFrom: {
      name: source.name,
      repo: catalog.repo,
      commit: catalog.commit,
    },
  });
}

export function duplicateMineSkill(id: string): MineSkill | null {
  const source = snapshot.mine.find((s) => s.id === id);
  if (!source) return null;
  return createSkill({
    name: `${source.name} (copy)`,
    description: source.description,
    category: source.category,
    inputs: source.inputs,
    outputs: source.outputs,
    failsWhen: source.failsWhen,
    verify: source.verify,
    body: source.body,
    forkedFrom: source.forkedFrom ?? { name: source.name },
  });
}

export function updateMineSkill(
  id: string,
  patch: Partial<Pick<MineSkill, 'name' | 'description' | 'category' | 'inputs' | 'outputs' | 'failsWhen' | 'verify' | 'body'>>,
): MineSkill | null {
  let updated: MineSkill | null = null;
  const mine = snapshot.mine.map((s) => {
    if (s.id !== id) return s;
    updated = {
      ...s,
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() || s.name : s.name,
      updatedAt: Date.now(),
    };
    return updated;
  });
  if (updated) commit({ ...snapshot, mine });
  return updated;
}

export function removeSkill(id: string): void {
  commit({ ...snapshot, mine: snapshot.mine.filter((s) => s.id !== id) });
}
