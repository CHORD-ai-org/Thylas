import { describe, expect, it } from 'vitest';
import {
  MAX_SPACE_REVISIONS,
  applySpaceUpdate,
  emptySpaceOverview,
  isSpaceOverview,
  restoreSpaceRevision,
  serializeSpaceOverview,
  spaceScopeKey,
  type SpaceRecord,
} from './space-overview';

function seed(): SpaceRecord {
  return { current: emptySpaceOverview('ws-1', null), revisions: [] };
}

describe('space-overview', () => {
  it('increments version, stores provenance, and keeps prior revisions', () => {
    let rec = seed();
    rec = applySpaceUpdate(
      rec,
      { purpose: 'Keep chat MVP zero-pipeline', currentFocus: 'Finish M1-4' },
      { threadId: 't-1', messageId: 'm-1', updatedBy: 'user', at: '2026-12-22T10:00:00Z' },
      '2026-12-22T10:00:00Z',
    );
    expect(rec.current.version).toBe(1);
    expect(rec.revisions).toHaveLength(0);

    rec = applySpaceUpdate(
      rec,
      { currentFocus: 'Run M2 ablation' },
      { threadId: 't-1', messageId: 'm-2', updatedBy: 'user', at: '2026-12-22T11:00:00Z' },
      '2026-12-22T11:00:00Z',
    );
    expect(rec.current.version).toBe(2);
    expect(rec.revisions).toHaveLength(1);
    expect(rec.revisions[0]?.version).toBe(1);
    expect(rec.revisions[0]?.currentFocus).toBe('Finish M1-4');
    expect(isSpaceOverview(rec.current)).toBe(true);
  });

  it('restoring an older version pushes forward without deleting history', () => {
    let rec = seed();
    rec = applySpaceUpdate(rec, { purpose: 'v1 purpose', currentFocus: 'v1 focus' });
    rec = applySpaceUpdate(rec, { currentFocus: 'v2 focus' });
    rec = restoreSpaceRevision(rec, 1);

    expect(rec.current.version).toBe(3);
    expect(rec.current.currentFocus).toBe('v1 focus');
    expect(rec.revisions.map((r) => r.version)).toEqual([2, 1]);
  });

  it('caps revision history at MAX_SPACE_REVISIONS', () => {
    let rec = seed();
    for (let i = 1; i <= MAX_SPACE_REVISIONS + 5; i++) {
      rec = applySpaceUpdate(rec, { currentFocus: `step ${i}` });
    }
    expect(rec.revisions).toHaveLength(MAX_SPACE_REVISIONS);
  });

  it('serializes cleanly and distinguishes project vs workspace scope keys', () => {
    expect(spaceScopeKey('ws-1', null)).toBe('ws-1');
    expect(spaceScopeKey('ws-1', 'proj-9')).toBe('ws-1::proj-9');

    let rec = seed();
    rec = applySpaceUpdate(rec, {
      purpose: 'Hard question workbench',
      currentFocus: 'M1-4 UI',
      openWork: [{ id: 'w-1', text: 'Verify drift badge', status: 'open' }],
      nextFocus: 'Start M2-1',
    });
    const text = serializeSpaceOverview(rec.current);
    expect(text).toContain('Purpose Space (v1)');
    expect(text).toContain('- [ ] Verify drift badge');
  });
});
