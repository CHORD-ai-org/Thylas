import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COWORKERS } from '../data/coworkers';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  },
});

const fresh = async () => {
  vi.resetModules();
  return {
    ui: await import('./coworkersUi'),
    chat: await import('./chat'),
  };
};

beforeEach(() => {
  storage.clear();
});

describe('coworker directory UI preferences', () => {
  it('defaults to list mode and pins active coworkers before customization', async () => {
    const { ui } = await fresh();
    const state = ui.__readForTest();
    expect(state.mode).toBe('list');
    expect(ui.resolvePinnedIds(COWORKERS, state)).toEqual(['cw-reviewer', 'cw-scribe']);
  });

  it('persists mode toggle and caps custom pins at three', async () => {
    const { ui } = await fresh();
    ui.setDirectoryMode('grid');
    expect(ui.__readForTest().mode).toBe('grid');

    // Pin the third seed (paused archivist) into top-3
    const pinned = ui.togglePinCoworker('cw-archivist', COWORKERS);
    expect(pinned).toBe(true);
    expect(ui.resolvePinnedIds(COWORKERS, ui.__readForTest())).toEqual([
      'cw-archivist',
      'cw-reviewer',
      'cw-scribe',
    ]);

    // Unpinning removes it cleanly and stays customized
    const stillPinned = ui.togglePinCoworker('cw-reviewer', COWORKERS);
    expect(stillPinned).toBe(false);
    expect(ui.resolvePinnedIds(COWORKERS, ui.__readForTest())).toEqual([
      'cw-archivist',
      'cw-scribe',
    ]);
  });

  it('drops corrupted payloads gracefully', async () => {
    storage.set('thylas:coworkers:ui:v1', '{bad json');
    const { ui } = await fresh();
    expect(ui.__readForTest().mode).toBe('list');
    expect(ui.__readForTest().pinnedIds).toEqual([]);
  });
});

describe('coworker thread matching and interactive blocks', () => {
  it('matches conversations by explicit coworkerId first and falls back to legacy context name', async () => {
    const { chat } = await fresh();
    const explicit = chat.newConversation({ coworkerId: 'cw-reviewer', title: 'Audit #1' });
    const legacy = chat.newConversation({ title: 'Legacy thread' });
    chat.addContextSource(legacy.id, { kind: 'note', name: 'Protocol Reviewer' });
    const unrelated = chat.newConversation({ coworkerId: 'cw-scribe', title: 'Scribe work' });

    const all = chat.__readForTest().conversations;
    const reviewerThreads = chat.conversationsForCoworker(all, {
      id: 'cw-reviewer',
      name: 'Protocol Reviewer',
    });
    expect(reviewerThreads.map((c) => c.id)).toContain(explicit.id);
    expect(reviewerThreads.map((c) => c.id)).toContain(legacy.id);
    expect(reviewerThreads.map((c) => c.id)).not.toContain(unrelated.id);
  });
});
