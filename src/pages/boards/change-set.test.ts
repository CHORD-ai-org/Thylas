import { describe, expect, it } from 'vitest';
import {
  approvalHashOf,
  cardHash,
  commitChangeSet,
  prepareChangeSet,
  sceneHash,
  type CanvasChangeSet,
  type CanvasOp,
  type SceneState,
} from './change-set';
import { emptyHistory, undoHistory } from './history';
import { type BoardScene, type SceneCard, type SceneEdge } from './scene';

const user = { kind: 'user', id: 'u1' } as const;
const agent = { kind: 'agent', id: 'orchestrator' } as const;

function card(id: string, sectionId: string, x: number, y: number): SceneCard {
  return {
    id,
    sectionId,
    x,
    y,
    w: 264,
    h: 0,
    title: `Card ${id}`,
    eyebrow: 'Note',
    lines: ['one line'],
    color: 'plain',
  };
}

function edge(id: string, from: string, to: string): SceneEdge {
  return { id, from, to, fromSide: 'r', toSide: 'l', shape: 'curve', direction: 'one' };
}

function scene(): BoardScene {
  return {
    version: 2,
    id: 'board_demo',
    name: 'Demo board',
    updated: '2026-11-27T00:00:00.000Z',
    sections: [
      { id: 'sec_a', title: 'A', color: 'plain', x: 0, y: 0, w: 600, h: 400 },
      { id: 'sec_b', title: 'B', color: 'stone', x: 640, y: 0, w: 600, h: 400 },
    ],
    cards: [card('card_1', 'sec_a', 40, 60), card('card_2', 'sec_a', 340, 60)],
    edges: [],
  };
}

function state(current: BoardScene = scene(), revision = 7): SceneState {
  return { scene: current, revision };
}

function changeSet(current: SceneState, ops: CanvasOp[], patch: Partial<CanvasChangeSet> = {}): CanvasChangeSet {
  return {
    changeSetId: 'cs_1',
    boardId: current.scene.id,
    createdAt: 1_764_230_500_000,
    actor: agent,
    base: { schemaVersion: 2, revision: current.revision, sceneHash: sceneHash(current.scene) },
    ops,
    provenance: { sources: ['brief:eb_1'], evidence: ['e1'], reasoning: 'add a link' },
    risk: 'low',
    approval: { mode: 'release', required: false },
    validation: { ok: false, errors: [] },
    status: 'draft',
    ...patch,
  };
}

function codes(result: { ok: boolean; errors?: Array<{ code: string }> }): string[] {
  return (result.errors ?? []).map((error) => error.code);
}

describe('prepare — base binding', () => {
  it('accepts a change set written against the current revision and content', () => {
    const current = state();
    const result = prepareChangeSet(current, changeSet(current, [{ opId: 'op1', kind: 'create-edge', edge: edge('e1', 'card_1', 'card_2') }]));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prepared.changeSet.status).toBe('validated');
    expect(result.prepared.changeSet.approval).toMatchObject({ mode: 'release', required: false });
    expect(result.prepared.nextScene.edges).toHaveLength(1);
    expect(result.prepared.changeSet.validation.nextSceneHash).toBe(result.prepared.nextSceneHash);
  });

  it('refuses a stale revision and a stale scene hash, and never rewrites the plan', () => {
    const current = state();
    const ops: CanvasOp[] = [{ opId: 'op1', kind: 'move-card', cardId: 'card_1', x: 80, y: 80, sectionId: 'sec_a' }];

    const staleRevision = prepareChangeSet(current, changeSet(current, ops, {
      base: { schemaVersion: 2, revision: 6, sceneHash: sceneHash(current.scene) },
    }));
    expect(staleRevision).toMatchObject({ ok: false, status: 'stale' });
    expect(codes(staleRevision)).toEqual(['stale-base']);

    const staleHash = prepareChangeSet(current, changeSet(current, ops, {
      base: { schemaVersion: 2, revision: 7, sceneHash: 'deadbeef' },
    }));
    expect(staleHash).toMatchObject({ ok: false, status: 'stale' });
  });

  it('ignores the `updated` timestamp, which is a save time rather than content', () => {
    const current = state();
    const plan = changeSet(current, [{ opId: 'op1', kind: 'move-card', cardId: 'card_1', x: 80, y: 80, sectionId: 'sec_a' }]);
    const touched: SceneState = { scene: { ...current.scene, updated: '2030-01-01T00:00:00.000Z' }, revision: 7 };

    expect(prepareChangeSet(touched, plan).ok).toBe(true);
  });

  it('withholds a change set aimed at another board', () => {
    const current = state();
    const result = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'move-card', cardId: 'card_1', x: 80, y: 80, sectionId: 'sec_a' },
    ], { boardId: 'board_other' }));

    expect(result).toMatchObject({ ok: false, status: 'withheld' });
    expect(codes(result)).toEqual(['cross-board']);
  });
});

describe('prepare — all or nothing', () => {
  it('refuses the whole batch when one op fails', () => {
    const current = state();
    const ops: CanvasOp[] = [
      { opId: 'op1', kind: 'create-section', section: { id: 'sec_c', title: 'C', color: 'sage', x: 0, y: 460, w: 400, h: 300 } },
      { opId: 'op2', kind: 'create-card', card: card('card_3', 'sec_c', 40, 500) },
      { opId: 'op3', kind: 'delete-card', cardId: 'card_missing' },
    ];
    const result = prepareChangeSet(current, changeSet(current, ops));

    expect(result).toMatchObject({ ok: false, status: 'withheld' });
    expect(codes(result)).toEqual(['unknown-target']);
    if (result.ok) throw new Error('unreachable');
    expect(result.errors[0]?.opId).toBe('op3');
  });

  it('applies ops in array order: an edge cannot precede its cards', () => {
    const current = state();
    const section: CanvasOp = {
      opId: 'op1',
      kind: 'create-section',
      section: { id: 'sec_c', title: 'C', color: 'sage', x: 0, y: 460, w: 400, h: 300 },
    };
    const newCard: CanvasOp = { opId: 'op2', kind: 'create-card', card: card('card_3', 'sec_c', 40, 500) };
    const link: CanvasOp = { opId: 'op3', kind: 'create-edge', edge: edge('e1', 'card_3', 'card_1') };

    expect(codes(prepareChangeSet(current, changeSet(current, [link, section, newCard])))).toEqual(['dangling-edge']);
    expect(prepareChangeSet(current, changeSet(current, [section, newCard, link])).ok).toBe(true);
  });

  it('refuses a create that reuses an id, and a card in a missing section', () => {
    const current = state();
    expect(codes(prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-card', card: card('card_1', 'sec_b', 700, 60) },
    ])))).toEqual(['duplicate-id']);

    expect(codes(prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-card', card: card('card_3', 'sec_missing', 700, 60) },
    ])))).toEqual(['unknown-target']);
  });

  it('leaves no dangling edge behind a deleted card', () => {
    const current = state();
    current.scene = { ...current.scene, edges: [edge('e1', 'card_1', 'card_2')] };
    const plan = changeSet(state(current.scene, current.revision), [{ opId: 'op1', kind: 'delete-card', cardId: 'card_1' }]);

    expect(codes(prepareChangeSet(current, plan))).toEqual(['dangling-edge']);
  });

  it('never cascades a section delete, and moves cards only when told to', () => {
    const current = state();
    const refuse = changeSet(current, [
      { opId: 'op1', kind: 'delete-section', sectionId: 'sec_a', cardPolicy: 'reject-if-nonempty' },
    ]);
    expect(codes(prepareChangeSet(current, refuse))).toEqual(['section-mismatch']);

    const move = changeSet(current, [
      { opId: 'op1', kind: 'delete-section', sectionId: 'sec_a', cardPolicy: 'move-to', moveToSectionId: 'sec_b' },
    ]);
    const result = prepareChangeSet(current, move);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prepared.nextScene.sections.map((s) => s.id)).toEqual(['sec_b']);
    expect(result.prepared.nextScene.cards.every((c) => c.sectionId === 'sec_b')).toBe(true);
  });
});

describe('prepare — target binding and patches', () => {
  it('refuses to patch a card that changed under the op', () => {
    const current = state();
    const ok = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'update-card', cardId: 'card_1', patch: { title: 'New' }, expectedHash: cardHash(current.scene.cards[0]!) },
    ]));
    expect(ok.ok).toBe(true);

    const stale = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'update-card', cardId: 'card_1', patch: { title: 'New' }, expectedHash: 'deadbeef' },
    ]));
    expect(codes(stale)).toEqual(['target-changed']);
  });

  it('keeps geometry out of update-card, and treats a no-op as refused', () => {
    const current = state();
    expect(codes(prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'update-card', cardId: 'card_1', patch: { x: 999 } as never },
    ])))).toEqual(['invalid-patch']);

    expect(codes(prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'update-card', cardId: 'card_1', patch: { title: 'Card card_1' } },
    ])))).toEqual(['no-op']);
  });

  it('rejects bad geometry and unsupported edge shapes', () => {
    const current = state();
    expect(codes(prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'resize-card', cardId: 'card_1', w: 40, h: 0 },
    ])))).toEqual(['invalid-geometry']);

    expect(codes(prepareChangeSet(current, changeSet(current, [
      {
        opId: 'op1',
        kind: 'create-edge',
        edge: { ...edge('e1', 'card_1', 'card_2'), shape: 'zigzag' as never },
      },
    ])))).toEqual(['invalid-shape']);
  });
});

describe('risk and approval class', () => {
  it('defers anything medium or high, releases a batch that is all low', () => {
    const current = state();
    const create = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-card', card: card('card_3', 'sec_b', 700, 60) },
    ]));
    expect(create.ok && create.prepared.changeSet).toMatchObject({
      risk: 'medium',
      status: 'awaiting-approval',
      approval: { mode: 'defer', required: true },
    });

    const release = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'move-card', cardId: 'card_1', x: 80, y: 80, sectionId: 'sec_a' },
      { opId: 'op2', kind: 'archive-card', cardId: 'card_2', archiveSectionId: 'sec_b' },
      { opId: 'op3', kind: 'create-edge', edge: edge('e1', 'card_1', 'card_2') },
    ]));
    expect(release.ok && release.prepared.changeSet).toMatchObject({
      risk: 'low',
      status: 'validated',
      approval: { mode: 'release', required: false },
    });
  });

  it('takes the highest risk in the batch', () => {
    const current = state();
    current.scene = { ...current.scene, edges: [edge('e1', 'card_1', 'card_2')] };
    const plan = changeSet(state(current.scene, current.revision), [
      { opId: 'op1', kind: 'move-card', cardId: 'card_1', x: 80, y: 80, sectionId: 'sec_a' },
      { opId: 'op2', kind: 'delete-edge', edgeId: 'e1' },
    ]);
    const result = prepareChangeSet(current, plan);
    expect(result.ok && result.prepared.changeSet.risk).toBe('high');
  });

  it('derives one intent per op, in order, from the batch provenance', () => {
    const current = state();
    const result = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-section', section: { id: 'sec_c', title: 'C', color: 'sage', x: 0, y: 460, w: 400, h: 300 } },
      { opId: 'op2', kind: 'create-card', card: card('card_3', 'sec_c', 40, 500) },
    ]));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { intents, changeSet: planned } = result.prepared;
    expect(intents.map((intent) => intent.intentId)).toEqual(['cs_1:op1', 'cs_1:op2']);
    expect(planned.intentIds).toEqual(['cs_1:op1', 'cs_1:op2']);
    expect(intents.map((intent) => intent.op)).toEqual(['create', 'create']);
    expect(intents[0]?.provenance.sources).toEqual(['brief:eb_1']);
    expect(intents[1]?.before).toBeUndefined();
  });
});

describe('commit', () => {
  function releasePlan() {
    const current = state();
    const result = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-edge', edge: edge('e1', 'card_1', 'card_2') },
    ]));
    if (!result.ok) throw new Error(`expected a plan, got ${codes(result).join(', ')}`);
    return { current, prepared: result.prepared };
  }

  it('applies a released batch for a user, records the snapshot, and undoes by restoring it', () => {
    const { current, prepared } = releasePlan();
    const committed = commitChangeSet({ prepared, state: current, by: user, history: emptyHistory, now: 42 });

    expect(committed.ok).toBe(true);
    if (!committed.ok) return;
    expect(committed.changeSet.status).toBe('applied');
    expect(committed.changeSet.approval.approvalHash).toBe(prepared.approvalHash);
    expect(committed.changeSet.approval.approvedBy).toBeUndefined();
    expect(committed.scene.edges).toHaveLength(1);

    const undone = undoHistory(committed.history!, committed.scene);
    expect(undone?.scene).toEqual(current.scene);
    expect(undone?.label).toBe('Change set cs_1');
  });

  it('refuses a medium-risk batch until the exact payload is approved', () => {
    const current = state();
    const result = prepareChangeSet(current, changeSet(current, [
      { opId: 'op1', kind: 'create-card', card: card('card_3', 'sec_b', 700, 60) },
    ]));
    if (!result.ok) throw new Error('expected a plan');
    const { prepared } = result;

    expect(codes(commitChangeSet({ prepared, state: current, by: user }))).toEqual(['approval-mismatch']);
    expect(codes(commitChangeSet({ prepared, state: current, by: user, approvedHash: 'deadbeef' }))).toEqual([
      'approval-mismatch',
    ]);

    const approved = commitChangeSet({ prepared, state: current, by: user, approvedHash: prepared.approvalHash });
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.changeSet.approval).toMatchObject({ approvedBy: user, approvedAt: expect.any(Number) });
  });

  it('keeps commit authority with the user, even for a release', () => {
    const { current, prepared } = releasePlan();
    expect(commitChangeSet({ prepared, state: current, by: agent })).toMatchObject({
      ok: false,
      status: 'withheld',
    });
    expect(codes(commitChangeSet({ prepared, state: current, by: agent }))).toEqual(['unauthorized']);
    expect(commitChangeSet({ prepared, state: current, by: agent, granted: true }).ok).toBe(true);
  });

  it('re-checks the base at commit time and does not retry a stale plan', () => {
    const { current, prepared } = releasePlan();
    const moved = state({ ...current.scene, name: 'Renamed' }, 8);
    const result = commitChangeSet({ prepared, state: moved, by: user });

    expect(result).toMatchObject({ ok: false, status: 'stale' });
    expect(codes(result)).toEqual(['stale-base']);
  });

  it('detects a plan that was altered after it was prepared', () => {
    const { current, prepared } = releasePlan();
    prepared.changeSet.ops.push({ opId: 'op2', kind: 'create-edge', edge: edge('e2', 'card_2', 'card_1') });

    expect(codes(commitChangeSet({ prepared, state: current, by: user, approvedHash: prepared.approvalHash }))).toEqual([
      'approval-mismatch',
    ]);
  });

  it('binds the approval hash to the batch and the resulting scene, not to an id', () => {
    const { prepared } = releasePlan();
    const other = { ...prepared.changeSet, changeSetId: 'cs_2' };
    expect(approvalHashOf(other, prepared.nextSceneHash)).not.toBe(prepared.approvalHash);
    expect(approvalHashOf(prepared.changeSet, `${prepared.nextSceneHash}:x`)).not.toBe(prepared.approvalHash);
  });
});
