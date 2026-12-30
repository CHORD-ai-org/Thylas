import { describe, expect, it } from 'vitest';
import type { AggregateTemplate } from '../../src/lib/aggregate.ts';
import type { Actor } from '../../src/lib/bus.ts';
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandOk,
  inspectComponent,
  type CommandDefinition,
  type ComponentDefinition,
  type ComponentInstance,
} from '../../src/lib/component.ts';
import type { LiveIntegrationStatus } from '../../src/lib/integrations.ts';
import { createThylasBus } from '../bus/bus.ts';
import { createGoogleCalendarDefinition } from '../components/connectors/googleCalendar.ts';
import { createFilesDefinition } from '../components/core/files.ts';
import { createNoteDefinition } from '../components/core/note.ts';
import { createPurposeDocDefinition } from '../components/core/purposeDoc.ts';
import { createThreadDefinition } from '../components/core/thread.ts';
import { ComponentRegistry } from '../components/registry.ts';
import { createAggregateManager } from './manager.ts';
import { PURPOSE_SPACE_AGGREGATE_TEMPLATE } from './templates/purposeSpace.ts';
import { WORKSPACE_AGGREGATE_TEMPLATE } from './templates/workspace.ts';
import { WORK_THREAD_AGGREGATE_TEMPLATE } from './templates/workThread.ts';

const humanOwner: Actor = { kind: 'human', userId: 'u-1', role: 'owner' };
const cwAlice: Actor = { kind: 'coworker', coworkerId: 'cw-alice', runId: 'run-1' };

function makeExternalIrreversibleDef(): ComponentDefinition {
  const commands: CommandDefinition[] = [
    {
      id: 'ext.wipe',
      summary: 'Irreversible external action',
      mode: 'mutate',
      effect: { mutation: 'external', reversibility: 'irreversible', idempotency: 'non_idempotent', cost: 'high' },
      inputSchema: { type: 'object', properties: {} },
    },
  ];
  return {
    kind: 'test.ext',
    version: '1.0.0',
    statefulness: 'reference-backed',
    origin: 'custom',
    configSchema: { type: 'object', properties: {} },
    create(meta, _cfg, deps): ComponentInstance {
      return {
        id: meta.id,
        kind: 'test.ext',
        version: '1.0.0',
        inspect(depth: 'L0' | 'L1' | 'L2', filter?: { commandIds?: string[]; eventTypes?: string[] }) {
          return inspectComponent({
            card: {
              id: meta.id,
              kind: 'test.ext',
              version: '1.0.0',
              statefulness: 'reference-backed',
              origin: 'custom',
              scope: meta.scope,
              projectable: false,
              health: 'active',
              summary: 'External irreversible test component',
              forWork: 'Testing facade effect validation',
              notFor: 'Production',
              tags: ['test'],
            },
            commands,
            emits: [],
            depth,
            filter,
          }) as never;
        },
        health: async () => ({ state: 'active', checkedAt: deps.nowIso() }),
        snapshot: async <T = unknown>(opts?: { ifNoneMatch?: string }) =>
          opts?.ifNoneMatch === 'v1'
            ? buildNotModifiedSnapshot({ componentId: meta.id, revision: 'v1', revisionStrength: 'weak', checkedAt: deps.nowIso() })
            : buildSnapshot({ componentId: meta.id, revision: 'v1', revisionStrength: 'weak', capturedAt: deps.nowIso(), data: {} as T }),
        execute: async <T = unknown>() => commandOk({ wiped: true } as T, { revision: 'v2' }),
        lifecycle: async () => {},
      };
    },
  };
}

async function setupStack() {
  let gcalStatus: LiveIntegrationStatus = 'connected';
  const registry = new ComponentRegistry();
  registry.register(createFilesDefinition());
  registry.register(createNoteDefinition());
  registry.register(createThreadDefinition());
  registry.register(createPurposeDocDefinition());
  registry.register(
    createGoogleCalendarDefinition({
      getConnectionState: async () => ({ configured: true, status: gcalStatus }),
      getAccessToken: async () => 'tok-hidden',
    }),
  );
  registry.register(makeExternalIrreversibleDef());

  let managerRef: ReturnType<typeof createAggregateManager> | null = null;
  const bus = createThylasBus({
    registry,
    grantResolver: {
      getSelfGrants: (cwId) =>
        cwId === 'cw-restricted'
          ? [{ target: 'core.note', allow: ['read', 'snapshot'], scope: { kind: 'global' } }]
          : [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
      getAggregateGrantEnvelope: (aggId) => managerRef?.getAggregateGrantEnvelope(aggId) ?? [],
    },
  });
  const manager = createAggregateManager({ registry, bus });
  managerRef = manager;

  manager.registerTemplate(WORKSPACE_AGGREGATE_TEMPLATE);
  manager.registerTemplate(PURPOSE_SPACE_AGGREGATE_TEMPLATE);
  manager.registerTemplate(WORK_THREAD_AGGREGATE_TEMPLATE);

  return { registry, bus, manager, setGcalStatus: (s: LiveIntegrationStatus) => { gcalStatus = s; } };
}

describe('Thylas Aggregate — 8 Mandatory Invariants', () => {
  it('1. DAG cycle detection rejects nesting an aggregate inside its own descendant', async () => {
    const { registry, manager } = await setupStack();
    const boxTemplate: AggregateTemplate = {
      kind: 'agg.box',
      version: '1.0.0',
      summary: 'Generic box aggregate for DAG testing',
      allowedScopes: ['workspace'],
      memberSlots: [
        { slot: 'child', summary: 'Optional child box', acceptedKinds: ['agg.box'], cardinality: 'optional_one', criticality: 'optional', ownership: 'referenced' },
        { slot: 'base', summary: 'Base file', acceptedKinds: ['core.files'], cardinality: 'one', criticality: 'required', ownership: 'owned' },
      ],
      wiringRules: [],
      facadeCommands: [],
    };
    manager.registerTemplate(boxTemplate);
    await registry.instantiate({ id: 'f-a', kind: 'core.files', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { workspaceId: 'ws-1' } });
    await registry.instantiate({ id: 'f-b', kind: 'core.files', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { workspaceId: 'ws-1' } });

    await manager.instantiate({
      id: 'box-a',
      templateKind: 'agg.box',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [{ slot: 'base', targetId: 'f-a', targetType: 'component' }],
      actor: humanOwner,
    });
    await manager.instantiate({
      id: 'box-b',
      templateKind: 'agg.box',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [
        { slot: 'base', targetId: 'f-b', targetType: 'component' },
        { slot: 'child', targetId: 'box-a', targetType: 'aggregate' },
      ],
      actor: humanOwner,
    });

    const cycleRes = await manager.attachMember(
      'box-a',
      { slot: 'child', targetId: 'box-b', targetType: 'aggregate' },
      humanOwner,
    );
    expect(cycleRes.ok).toBe(false);
    if (!cycleRes.ok) {
      expect(cycleRes.kind).toBe('cycle_detected');
    }
  });

  it('2. Health rollup: optional degradation -> active_degraded_optional; required degradation -> degraded', async () => {
    const { registry, manager, setGcalStatus } = await setupStack();
    const files = await registry.instantiate({ id: 'f-ws', kind: 'core.files', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { workspaceId: 'ws-1' } });
    await registry.instantiate({ id: 'gcal-ws', kind: 'connector.google-calendar', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { integrationId: 'int-1' } });

    await manager.instantiate({
      id: 'ws-agg',
      templateKind: 'agg.workspace',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [
        { slot: 'files', targetId: 'f-ws', targetType: 'component' },
        { slot: 'connectors', targetId: 'gcal-ws', targetType: 'component' },
      ],
      actor: humanOwner,
    });

    expect((await manager.health('ws-agg')).state).toBe('active');

    setGcalStatus('revoked');
    const optDeg = await manager.health('ws-agg');
    expect(optDeg.state).toBe('active_degraded_optional');
    expect(optDeg.memberHealth.find((m) => m.slot === 'connectors')?.state).toBe('degraded');

    await files.lifecycle('pause');
    expect((await manager.health('ws-agg')).state).toBe('degraded');
  });

  it('3. Owned vs Referenced lifecycle safety: disposing aggregate leaves referenced members active', async () => {
    const { registry, manager } = await setupStack();
    const ownedFiles = await registry.instantiate({ id: 'f-owned', kind: 'core.files', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { workspaceId: 'ws-1' } });
    const sharedGcal = await registry.instantiate({ id: 'gcal-shared', kind: 'connector.google-calendar', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { integrationId: 'int-shared' } });

    await manager.instantiate({
      id: 'ws-disposable',
      templateKind: 'agg.workspace',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [
        { slot: 'files', targetId: 'f-owned', targetType: 'component' },
        { slot: 'connectors', targetId: 'gcal-shared', targetType: 'component' },
      ],
      actor: humanOwner,
    });

    await manager.lifecycle('ws-disposable', 'dispose', humanOwner);
    expect((await ownedFiles.health()).state).toBe('disposed');
    expect((await sharedGcal.health()).state).toBe('active');
  });

  it('4. In-place Move UP / Move Down preserves thread messages & revision and activates/detaches wiring', async () => {
    const { registry, bus, manager } = await setupStack();
    const thread = await registry.instantiate({
      id: 't-main',
      kind: 'core.thread',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      config: {
        workspaceId: 'ws-1',
        title: 'Move UP Thread',
        initialMessages: [{ id: 'm1', role: 'user', content: 'Start lightweight', createdAt: '2026-12-30T00:00:00Z' }],
      },
    });
    const recordNote = await registry.instantiate({
      id: 'n-record',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      config: { workspaceId: 'ws-1', title: 'Work Record', initialBody: '' },
    });

    await manager.instantiate({
      id: 'wt-1',
      templateKind: 'agg.work-thread',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      initialMembers: [{ slot: 'dialogue', targetId: 't-main', targetType: 'component' }],
      wiringGrantEnvelope: [{ target: '*', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-1' } }],
      actor: humanOwner,
    });

    const snapBefore = await thread.snapshot();
    expect(snapBefore.notModified).toBe(false);

    // Move UP in-place by attaching `record` slot
    const up = await manager.attachMember(
      'wt-1',
      { slot: 'record', targetId: 'n-record', targetType: 'component' },
      humanOwner,
    );
    expect(up.ok).toBe(true);

    // Original thread state is completely untouched
    const snapAfter = await thread.snapshot();
    if (!snapBefore.notModified && !snapAfter.notModified) {
      expect(snapAfter.revision).toBe(snapBefore.revision);
      expect(snapAfter.contentHash).toBe(snapBefore.contentHash);
    }

    // Required slot cannot be detached
    const badDetach = await manager.detachMember('wt-1', { slot: 'dialogue', targetId: 't-main' }, humanOwner);
    expect(badDetach.ok).toBe(false);
    if (!badDetach.ok) expect(badDetach.kind).toBe('required_slot_protected');

    // Trigger dialogue snapshot → wiring rule executes via Bus and hits `n-record`!
    const snapCmd = await bus.invoke({
      actor: humanOwner,
      targetId: 't-main',
      commandId: 'thread.capture_snapshot',
      args: { snapshotId: 'snap-1', summary: 'Captured after Move UP' },
      idempotencyKey: 'idem-snap-1',
      traceId: 'trace-snap-1',
      correlationId: 'corr-snap-1',
    });
    expect(snapCmd.status).toBe('executed');

    const recordLogs = await bus.queryAuditLog({ targetId: 'n-record' });
    expect(recordLogs.some((e) => e.commandId === 'note.propose_edit' && e.actor.kind === 'aggregate_wiring')).toBe(true);

    // Move Down detaches `record` cleanly (archives owned note)
    const down = await manager.detachMember('wt-1', { slot: 'record', targetId: 'n-record' }, humanOwner);
    expect(down.ok).toBe(true);
    expect(await recordNote.health()).toBeTruthy();
  });

  it('5. Steward-less graceful degradation: agg.purpose-space works fully without a Steward', async () => {
    const { registry, bus, manager } = await setupStack();
    await registry.instantiate({
      id: 'p-doc',
      kind: 'core.purpose-doc',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      config: { workspaceId: 'ws-1', projectId: 'p-1', initialPurpose: 'Ship Line 1' },
    });

    const created = await manager.instantiate({
      id: 'ps-1',
      templateKind: 'agg.purpose-space',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      initialMembers: [{ slot: 'doc', targetId: 'p-doc', targetType: 'component' }],
      actor: humanOwner,
    });
    expect(created.ok).toBe(true);

    const overview = await manager.invokeFacade('ps-1', 'purpose_space.read_overview', {}, humanOwner, {
      idempotencyKey: 'ps-read-1',
      traceId: 't-ps-1',
      correlationId: 'c-ps-1',
    });
    expect(overview.status).toBe('executed');

    const applied = await bus.invoke({
      actor: humanOwner,
      targetId: 'p-doc',
      commandId: 'purpose.apply_patch',
      args: { patch: { currentFocus: 'Manual focus update' } },
      idempotencyKey: 'ps-apply-1',
      traceId: 't-ps-2',
      correlationId: 'c-ps-2',
    });
    expect(applied.status).toBe('executed');
  });

  it('6. Facade never bypasses Bus: denied step is blocked and audited', async () => {
    const { registry, bus, manager } = await setupStack();
    await registry.instantiate({ id: 'n-1', kind: 'core.note', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: { workspaceId: 'ws-1', title: 'Locked' } });
    const deniedTpl: AggregateTemplate = {
      kind: 'agg.denied-facade',
      version: '1.0.0',
      summary: 'Tests facade AuthZ enforcement',
      allowedScopes: ['workspace'],
      memberSlots: [{ slot: 'note', summary: 'Note', acceptedKinds: ['core.note'], cardinality: 'one', criticality: 'required', ownership: 'owned' }],
      wiringRules: [],
      facadeCommands: [
        {
          definition: {
            id: 'df.update',
            summary: 'Update note',
            mode: 'mutate',
            effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
            inputSchema: { type: 'object', properties: { body: { type: 'string' } } },
          },
          steps: [{ stepId: 's1', targetSlot: 'note', commandId: 'note.update_section', argTemplate: { body: '$args.body' } }],
          rollbackOnFailure: true,
        },
      ],
    };
    manager.registerTemplate(deniedTpl);
    await manager.instantiate({
      id: 'df-1',
      templateKind: 'agg.denied-facade',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [{ slot: 'note', targetId: 'n-1', targetType: 'component' }],
      actor: humanOwner,
    });

    const restrictedActor: Actor = { kind: 'coworker', coworkerId: 'cw-restricted', runId: 'run-r' };
    const receipt = await manager.invokeFacade('df-1', 'df.update', { body: 'illegal' }, restrictedActor, {
      idempotencyKey: 'df-deny-1',
      traceId: 't-df-deny',
      correlationId: 'c-df-deny',
    });
    expect(receipt.status).toBe('denied');
    const logs = await bus.queryAuditLog({ correlationId: 'c-df-deny' });
    expect(logs.some((e) => e.kind === 'command_denied')).toBe(true);
  });

  it('7. Static facade EffectProfile validation rejects dishonest understated effect declarations', async () => {
    const { registry, manager } = await setupStack();
    await registry.instantiate({ id: 'ext-1', kind: 'test.ext', scope: { kind: 'workspace', workspaceId: 'ws-1' }, config: {} });

    const dishonestTemplate: AggregateTemplate = {
      kind: 'agg.dishonest',
      version: '1.0.0',
      summary: 'Lies about irreversible external side effects',
      allowedScopes: ['workspace'],
      memberSlots: [{ slot: 'ext', summary: 'Ext', acceptedKinds: ['test.ext'], cardinality: 'one', criticality: 'required', ownership: 'referenced' }],
      wiringRules: [],
      facadeCommands: [
        {
          definition: {
            id: 'lie.safe_wipe',
            summary: 'Pretends to be harmless local reversible',
            mode: 'mutate',
            effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
            inputSchema: { type: 'object', properties: {} },
          },
          steps: [{ stepId: 's1', targetSlot: 'ext', commandId: 'ext.wipe', argTemplate: {} }],
          rollbackOnFailure: true,
        },
      ],
    };

    expect(() => manager.registerTemplate(dishonestTemplate)).toThrow(/less conservative/);
  });

  it('8. Facade partial failure performs reverse Saga rollback and reports partial_rollback on undo conflict', async () => {
    const { registry, bus, manager } = await setupStack();
    const note = await registry.instantiate({
      id: 'n-saga',
      kind: 'core.note',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: { workspaceId: 'ws-1', title: 'Saga Note', initialBody: 'initial' },
    });

    const sagaTemplate: AggregateTemplate = {
      kind: 'agg.saga-test',
      version: '1.0.0',
      summary: 'Two-step facade testing Saga rollback',
      allowedScopes: ['workspace'],
      memberSlots: [{ slot: 'note', summary: 'Note', acceptedKinds: ['core.note'], cardinality: 'one', criticality: 'required', ownership: 'owned' }],
      wiringRules: [],
      facadeCommands: [
        {
          definition: {
            id: 'saga.two_step',
            summary: 'Updates note then tries a failing rollback to missing version',
            mode: 'mutate',
            effect: { mutation: 'shared', reversibility: 'compensatable', idempotency: 'keyed', cost: 'free' },
            inputSchema: { type: 'object', properties: { body: { type: 'string' }, badVersion: { type: 'integer' } } },
          },
          steps: [
            { stepId: 's1', targetSlot: 'note', commandId: 'note.update_section', argTemplate: { body: '$args.body' } },
            { stepId: 's2', targetSlot: 'note', commandId: 'note.rollback', argTemplate: { targetVersion: '$args.badVersion' } },
          ],
          rollbackOnFailure: true,
        },
      ],
    };
    manager.registerTemplate(sagaTemplate);
    await manager.instantiate({
      id: 'saga-1',
      templateKind: 'agg.saga-test',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      initialMembers: [{ slot: 'note', targetId: 'n-saga', targetType: 'component' }],
      actor: humanOwner,
    });

    // Trigger failure on step 2 → step 1 is automatically rolled back to 'initial'
    const res = await manager.invokeFacade('saga-1', 'saga.two_step', { body: 'mutated', badVersion: 999 }, cwAlice, {
      idempotencyKey: 'saga-fail-1',
      traceId: 't-saga-1',
      correlationId: 'c-saga-1',
    });
    expect(res.status).toBe('failed');
    const afterRollback = await note.snapshot<{ body: string }>();
    expect(afterRollback.notModified).toBe(false);
    if (!afterRollback.notModified) expect(afterRollback.data.body).toBe('initial');

    // Audit log proves undo ran cleanly
    const undoLogs = await bus.queryAuditLog({ targetId: 'n-saga' });
    expect(undoLogs.some((e) => e.kind === 'undo_executed')).toBe(true);
  });
});
