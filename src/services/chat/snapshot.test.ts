import { beforeEach, describe, expect, it, vi } from 'vitest';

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

beforeEach(() => {
  storage.clear();
  vi.resetModules();
});

describe('chat snapshot & drift', () => {
  it('captures real note excerpt and version, and detects drift after note edit', async () => {
    const notes = await import('../../state/notes');
    const snap = await import('./snapshot');

    const created = notes.createNote({ scope: 'personal', title: 'Architecture spec' });
    notes.saveNote(created.id, 'Keep MVP at one streaming model call.', created.version);
    const saved = notes.listNotes().find((n) => n.id === created.id)!;

    const captured = snap.captureSnapshot([
      { id: 'ctx-1', kind: 'note', sourceId: saved.id, name: saved.title },
      { id: 'ctx-2', kind: 'integration', sourceId: 'int-1', name: 'Notion' },
    ]);

    expect(captured.entries[0]?.sourceVersion).toBe(`v${saved.version}`);
    expect(captured.entries[0]?.excerpt).toContain('one streaming model call');
    expect(captured.entries[1]?.unreadReason).toBeTruthy();
    expect(snap.detectSnapshotDrift(captured).drifted).toBe(false);

    notes.saveNote(saved.id, 'Updated spec body.', saved.version);
    const drift = snap.detectSnapshotDrift(captured);
    expect(drift.drifted).toBe(true);
    expect(drift.items[0]).toMatchObject({
      sourceId: saved.id,
      capturedVersion: `v${saved.version}`,
      currentVersion: `v${saved.version + 1}`,
    });
  });

  it('records explicit truncationReason when a manual range is attached', async () => {
    const notes = await import('../../state/notes');
    const snap = await import('./snapshot');

    const created = notes.createNote({ scope: 'personal', title: 'Long note' });
    notes.saveNote(created.id, 'A'.repeat(200), created.version);

    const captured = snap.captureSnapshot([
      {
        id: 'ctx-1',
        kind: 'note',
        sourceId: created.id,
        name: created.title,
        range: { start: 0, end: 20 },
      },
    ]);
    expect(captured.entries[0]?.truncated).toBe(true);
    expect(captured.entries[0]?.truncationReason).toMatch(/^chars 0\.\.20 of /);
  });

  it('formats latency cleanly', async () => {
    const { formatLatency } = await import('./snapshot');
    expect(formatLatency(420)).toBe('420 ms');
    expect(formatLatency(1450)).toBe('1.5s');
  });
});
