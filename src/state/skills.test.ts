import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  },
});

const fresh = async () => {
  vi.resetModules();
  return import('./skills');
};

beforeEach(() => {
  storage.clear();
});

describe('skills store (catalog-backed)', () => {
  it('exposes the vendored catalog with eight categories', async () => {
    const s = await fresh();
    expect(s.CATALOG_SKILLS.length).toBeGreaterThan(100);
    expect(s.CATALOG_CATEGORIES.length).toBe(8);
    expect(s.CATALOG_META.repo).toBe('CHORD-ai-org/chord-ai-skills');
    expect(s.repoUrlFor('skills/02-engineering/x/SKILL.md')).toContain('github.com');
  });

  it('official enable state toggles and persists; blocked is locked off', async () => {
    const s = await fresh();
    const sample = s.CATALOG_SKILLS.find((x) => x.status !== 'blocked')!;
    expect(s.isOfficialEnabled(sample)).toBe(true);
    s.toggleOfficial(sample.name);
    expect(s.isOfficialEnabled(sample)).toBe(false);
    expect(storage.has('thylas:skills:v1')).toBe(true);
    const blocked = s.CATALOG_SKILLS.find((x) => x.status === 'blocked');
    if (blocked) {
      s.toggleOfficial(blocked.name);
      expect(s.isOfficialEnabled(blocked)).toBe(false);
    }
  });

  it('setAllEnabled turns everything off and on again', async () => {
    const s = await fresh();
    s.createSkill({ name: 'x' });
    s.setAllEnabled(false);
    expect(s.skillsView().mine.every((x) => !x.enabled)).toBe(true);
    expect(s.CATALOG_SKILLS.every((x) => !s.isOfficialEnabled(x))).toBe(true);
    s.setAllEnabled(true);
    expect(s.CATALOG_SKILLS.filter((x) => x.status !== 'blocked').every((x) => s.isOfficialEnabled(x))).toBe(true);
  });

  it('creates and removes a custom skill', async () => {
    const s = await fresh();
    const created = s.createSkill({ name: '  我的技能  ', description: 'd', category: '研究' });
    expect(created.source).toBe('mine');
    expect(created.name).toBe('我的技能');
    expect(s.skillsView().mine[0]!.id).toBe(created.id);
    s.removeSkill(created.id);
    expect(s.skillsView().mine.length).toBe(0);
  });

  it('migrates a v1 mixed list to mine-only', async () => {
    storage.set(
      'thylas:skills:v1',
      JSON.stringify({
        version: 1,
        skills: [
          { id: 'a', name: 'old-seed', source: 'official', enabled: true },
          { id: 'b', name: 'kept', description: 'd', category: '工程', source: 'mine', enabled: false },
        ],
      }),
    );
    const s = await fresh();
    expect(s.skillsView().mine.map((x) => x.name)).toEqual(['kept']);
  });
});
