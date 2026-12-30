import { describe, expect, it } from 'vitest';
import {
  actorKey,
  type Actor,
  type CommandEnvelope,
  type GrantRule,
} from '../../src/lib/bus.ts';
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandOk,
  inspectComponent,
  type CommandDefinition,
  type ComponentDefinition,
  type ComponentInstance,
} from '../../src/lib/component.ts';
import { createNoteDefinition } from '../components/core/note.ts';
import { createPurposeDocDefinition } from '../components/core/purposeDoc.ts';
import { ComponentRegistry } from '../components/registry.ts';
import { createThylasBus } from './bus.ts';

function makeEnvelope(overrides: Partial<CommandEnvelope> & Pick<CommandEnvelope, 'actor' | 'targetId' | 'commandId'>): CommandEnvelope {
  const id = Math.random().toString(36).slice(2, 10);
  return {
    args: {},
    idempotencyKey: `idem-${id}`,
    traceId: `trace-${id}`,
    correlationId: `corr-${id}`,
    ...overrides,
  };
}

/** Special test component exposing an external irreversible write, a fake-reversible write, and a self-grant command. */
function makeGovernanceTestComponent(): ComponentDefinition {
  const commands: CommandDefinition[] = [
    {
      id: 'ext.create_issue',
      summary: 'Create an issue on an external service.',
      mode: 'mutate',
      effect: { mutation: 'external', reversibility: 'irreversible', idempotency: 'non_idempotent', cost: 'medium' },
      inputSchema: { type: 'object', properties: { title: { type: 'string' } } },
    },
    {
      id: 'fake.reversible_no_inverse',
      summary: 'Claims reversible but intentionally omits InverseHandle.',
      mode: 'mutate',
      effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
      inputSchema: { type: 'object', properties: {} },
    },
    {
      id: 'cw.grant_capability',
      summary: 'Mutate a coworker capability grant.',
      mode: 'mutate',
      effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
      inputSchema: { type: 'object', properties: { coworkerId: { type: 'string' } } },
    },
  ];

  return {
    kind: 'test.gov-probe',
    version: '1.0.0',
    statefulness: 'stateful',
    origin: 'custom',
    configSchema: { type: 'object', properties: {} },
    create(meta, _cfg, deps): ComponentInstance {
      return {
        id: meta.id,
        kind: 'test.gov-probe',
        version: '1.0.0',
        inspect(depth: 'L0' | 'L1' | 'L2', filter?: { commandIds?: string[]; eventTypes?: string[] }) {
          return inspectComponent({
            card: {
              id: meta.id,
              kind: 'test.gov-probe',
              version: '1.0.0',
              statefulness: 'stateful',
              origin: 'custom',
              scope: meta.scope,
              projectable: false,
              health: 'active',
              summary: 'Governance probe component',
              forWork: 'Testing Ring 0 invariants',
              notFor: 'Production',
              tags: ['probe'],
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
            ? buildNotModifiedSnapshot({ componentId: meta.id, revision: 'v1', revisionStrength: 'strong', checkedAt: deps.nowIso() })
            : buildSnapshot({ componentId: meta.id, revision: 'v1', revisionStrength: 'strong', capturedAt: deps.nowIso(), data: { ok: true } as T }),
        execute: async <T = unknown>(commandId: string, args: Record<string, unknown>) =>
          commandOk({ executed: commandId, args } as T, { revision: 'v2', revisionStrength: 'strong' }),
        lifecycle: async () => {},
      };
    },
  };
}

describe('Thylas Bus Ring 0 — 10 Mandatory Invariants', () => {
  const humanOwner: Extract<Actor, { kind: 'human' }> = { kind: 'human', userId: 'u-1', role: 'owner' };
  const humanViewer: Extract<Actor, { kind: 'human' }> = { kind: 'human', userId: 'u-2', role: 'viewer' };
  const cwAlice: Actor = { kind: 'coworker', coworkerId: 'cw-alice', runId: 'run-1' };

  async function setupWorld() {
    const registry = new ComponentRegistry();
    registry.register(createNoteDefinition());
    registry.register(createPurposeDocDefinition());
    registry.register(makeGovernanceTestComponent());

    await registry.instantiate({
      id: 'cmp-note-1',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
      config: { workspaceId: 'ws-1', title: 'Shared Note', initialBody: 'v1 body' },
    });
    await registry.instantiate({
      id: 'cmp-secret-note',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-2', projectId: 'proj-secret' },
      config: { workspaceId: 'ws-2', title: 'Secret Note', initialBody: 'top secret' },
    });
    await registry.instantiate({
      id: 'cmp-probe',
      kind: 'test.gov-probe',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
      config: {},
    });
    return registry;
  }

  it('1. Zero-Leak discovery: unauthorized components and commands are invisible', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      grantResolver: {
        getSelfGrants: () => [
          { target: 'core.note', allow: ['read', 'snapshot'], scope: { kind: 'global' } },
        ],
        getWorkspaceGrants: (ws) =>
          ws === 'ws-1'
            ? [{ target: '*', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-1' } }]
            : [],
      },
    });

    const cards = await bus.discover({}, cwAlice);
    expect(cards.map((c) => c.id)).toEqual(['cmp-note-1']);

    const secretDesc = await bus.describe('cmp-secret-note', 'L1', cwAlice);
    expect(secretDesc).toBeNull();

    const noteDesc = await bus.describe('cmp-note-1', 'L1', cwAlice);
    expect(noteDesc?.commands.every((c) => c.mode === 'read')).toBe(true);
    expect(noteDesc?.commands.some((c) => c.id === 'note.update_section')).toBe(false);
  });

  it('2. 3-way grant intersection narrows authority when workspace revokes a grant', async () => {
    const registry = await setupWorld();
    let workspaceAllowsMutate = true;
    const bus = createThylasBus({
      registry,
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
        getWorkspaceGrants: () =>
          workspaceAllowsMutate
            ? [{ target: '*', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-1' } }]
            : [{ target: '*', allow: ['read', 'snapshot'], scope: { kind: 'workspace', workspaceId: 'ws-1' } }],
      },
    });

    const okRes = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'allowed update' },
    }));
    expect(okRes.status).toBe('executed');

    workspaceAllowsMutate = false;
    const deniedRes = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'blocked update' },
    }));
    expect(deniedRes.status).toBe('denied');
    if (deniedRes.status === 'denied') {
      expect(deniedRes.error.kind).toBe('policy_denied');
    }
  });

  it('3. aggregate_wiring anti-escalation: cannot exceed TriggeringActor ∩ AggregateEnvelope', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      grantResolver: {
        getAggregateGrantEnvelope: (): GrantRule[] => [
          { target: 'cmp-note-1', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-1' } },
        ],
        getActorById: (kind, id) => (kind === 'human' && id === 'u-2' ? humanViewer : null),
      },
    });

    const escalated = await bus.invoke(makeEnvelope({
      actor: {
        kind: 'aggregate_wiring',
        aggregateId: 'agg-1',
        subscriptionId: 'sub-1',
        triggeredBy: { kind: 'human', id: 'u-2' },
      },
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'should be blocked' },
    }));
    expect(escalated.status).toBe('denied');
  });

  it('4. Ring 0 no self-mutation of authority even under Autonomous policy profile', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      defaultPolicyProfile: 'autonomous',
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
      },
    });

    const res = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-probe',
      commandId: 'cw.grant_capability',
      args: { coworkerId: 'cw-alice' },
    }));
    expect(res.status).toBe('pending_gate');
    expect(res.governance.ring0Enforced).toBe(true);
    expect(res.governance.matchedRule).toBe('ring0.no_self_authority_mutation');
  });

  it('5. OPTIMISTIC_UNDO runs without blocking and flags missing InverseHandle violations', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      defaultPolicyProfile: 'balanced',
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
      },
    });

    // Proper reversible write → returns undoId
    const good = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'v2 body' },
    }));
    expect(good.status).toBe('executed');
    if (good.status === 'executed') {
      expect(good.governance.mode).toBe('OPTIMISTIC_UNDO');
      expect(good.undoId).toBeTruthy();
    }

    // Fake reversible write omitting inverse → logs missing_inverse_violation
    const fake = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-probe',
      commandId: 'fake.reversible_no_inverse',
      args: {},
    }));
    expect(fake.status).toBe('executed');
    const logs = await bus.queryAuditLog({ targetId: 'cmp-probe' });
    expect(logs.some((e) => e.kind === 'missing_inverse_violation')).toBe(true);
  });

  it('6. bus.undo restores prior state and returns stale_conflict on concurrent revision drift', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
      },
    });

    const w1 = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'edited-1' },
    }));
    expect(w1.status).toBe('executed');
    if (w1.status !== 'executed' || !w1.undoId) return;

    const undone = await bus.undo(w1.undoId, humanOwner);
    expect(undone.ok).toBe(true);

    // Now test stale conflict: write vA, then write vB, then try to undo vA
    const wA = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'edited-A' },
    }));
    await bus.invoke(makeEnvelope({
      actor: humanOwner,
      targetId: 'cmp-note-1',
      commandId: 'note.update_section',
      args: { body: 'edited-B-newer' },
    }));
    expect(wA.status).toBe('executed');
    if (wA.status !== 'executed' || !wA.undoId) return;

    const stale = await bus.undo(wA.undoId, humanOwner);
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.kind).toBe('stale_conflict');
    }
  });

  it('7. HARD_GATE + ScopedLease: approves, grants 2 uses, then re-gates on 3rd use', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
      },
    });

    const first = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-probe',
      commandId: 'ext.create_issue',
      args: { title: 'Issue 1' },
    }));
    expect(first.status).toBe('pending_gate');
    if (first.status !== 'pending_gate') return;

    const resolved = await bus.resolveGate(
      first.gateId,
      {
        decision: 'approve_with_lease',
        lease: {
          actorId: actorKey(cwAlice),
          targetFilter: { componentId: 'cmp-probe' },
          commandIds: ['ext.create_issue'],
          scope: { kind: 'workspace', workspaceId: 'ws-1' },
          maxUses: 2,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
      },
      humanOwner,
    );
    expect(resolved.status).toBe('executed');

    // Note: resolveGate consumed 0 uses? Wait — clearedGov carries leaseIdUsed so it consumed use 1!
    // Next call consumes use 2 (passes), 3rd call hits HARD_GATE again!
    const second = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-probe',
      commandId: 'ext.create_issue',
      args: { title: 'Issue 2' },
    }));
    expect(second.status).toBe('executed');

    const third = await bus.invoke(makeEnvelope({
      actor: cwAlice,
      targetId: 'cmp-probe',
      commandId: 'ext.create_issue',
      args: { title: 'Issue 3' },
    }));
    expect(third.status).toBe('pending_gate');
  });

  it('8. Event time-window coalescing folds bursts with the same coalesceKey', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({ registry });
    const received: Array<{ mergedCount?: number }> = [];

    bus.subscribe(
      {
        id: 'sub-coalesce',
        subscriberId: 'ui-1',
        subscriberKind: 'ui_stream',
        coalesceWindowMs: 5_000,
        predicate: { eventTypes: ['note.updated'] },
        handler: (evt) => {
          received.push({ mergedCount: evt.mergedCount });
        },
      },
      humanOwner,
    );

    for (let i = 0; i < 10; i += 1) {
      await bus.eventRouter.publish({
        type: 'note.updated',
        priority: 'P1',
        sourceComponentId: 'cmp-note-1',
        sourceKind: 'core.note',
        scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
        payload: { revision: 'same-key' },
        correlationId: 'corr-burst',
        causationId: `cause-${i}`,
        causationDepth: 1,
        visitedEdges: [],
      });
    }

    expect(received.length).toBe(0);
    await bus.flushCoalescedEvents();
    expect(received.length).toBe(1);
    expect(received[0]?.mergedCount).toBe(10);
  });

  it('9. Sliding-window wake-up quota routes overflow events to deferred_inbox', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({ registry });
    let delivered = 0;

    bus.subscribe(
      {
        id: 'sub-quota',
        subscriberId: 'cw-noisy',
        subscriberKind: 'coworker',
        maxWakeupsPerMinute: 2,
        predicate: { eventTypes: ['note.updated'] },
        handler: () => {
          delivered += 1;
        },
      },
      cwAlice,
    );

    for (let i = 0; i < 5; i += 1) {
      await bus.eventRouter.publish({
        type: 'note.updated',
        priority: 'P2',
        sourceComponentId: 'cmp-note-1',
        sourceKind: 'core.note',
        scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
        payload: { seq: i },
        correlationId: 'corr-quota',
        causationId: `c-${i}`,
        causationDepth: 1,
        visitedEdges: [],
      });
    }

    expect(delivered).toBe(2);
    expect(bus.getDeferredInbox('sub-quota').length).toBe(3);
    const logs = await bus.queryAuditLog({ correlationId: 'corr-quota' });
    expect(logs.filter((l) => l.kind === 'event_throttled').length).toBe(3);
  });

  it('10. Cycle breaker halts A->B->A resonance and chains exceeding maxCausationDepth', async () => {
    const registry = await setupWorld();
    const bus = createThylasBus({
      registry,
      maxCausationDepth: 4,
    });
    const alerts: unknown[] = [];

    bus.subscribe(
      {
        id: 'sub-alerts',
        subscriberId: 'monitor',
        subscriberKind: 'system',
        predicate: { eventTypes: ['bus.cycle_broken'] },
        handler: (evt) => {
          alerts.push(evt.payload);
        },
      },
      { kind: 'system', service: 'monitor' },
    );

    // Repeating edge cycle
    bus.subscribe(
      {
        id: 'sub-a',
        subscriberId: 'agg-loop',
        subscriberKind: 'aggregate_wiring',
        predicate: { eventTypes: ['ping'] },
        handler: async (evt) => {
          await bus.eventRouter.publish({
            type: 'pong',
            priority: 'P2',
            sourceComponentId: 'comp-b',
            sourceKind: 'test',
            scope: evt.scope,
            payload: {},
            correlationId: evt.correlationId,
            causationId: evt.id,
            causationDepth: evt.causationDepth + 1,
            visitedEdges: evt.visitedEdges,
          });
        },
      },
      humanOwner,
    );
    bus.subscribe(
      {
        id: 'sub-b',
        subscriberId: 'agg-loop',
        subscriberKind: 'aggregate_wiring',
        predicate: { eventTypes: ['pong'] },
        handler: async (evt) => {
          await bus.eventRouter.publish({
            type: 'ping',
            priority: 'P2',
            sourceComponentId: 'comp-a',
            sourceKind: 'test',
            scope: evt.scope,
            payload: {},
            correlationId: evt.correlationId,
            causationId: evt.id,
            causationDepth: evt.causationDepth + 1,
            visitedEdges: evt.visitedEdges,
          });
        },
      },
      humanOwner,
    );

    await bus.eventRouter.publish({
      type: 'ping',
      priority: 'P2',
      sourceComponentId: 'comp-a',
      sourceKind: 'test',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      payload: {},
      correlationId: 'corr-cycle',
      causationId: 'root',
      causationDepth: 1,
      visitedEdges: [],
    });

    expect(alerts.some((a) => (a as { reason?: string }).reason === 'edge_cycle')).toBe(true);

    // Depth overflow
    await bus.eventRouter.publish({
      type: 'ping',
      priority: 'P2',
      sourceComponentId: 'comp-x',
      sourceKind: 'test',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      payload: {},
      correlationId: 'corr-depth',
      causationId: 'root',
      causationDepth: 5,
      visitedEdges: [],
    });
    expect(alerts.some((a) => (a as { reason?: string }).reason === 'max_depth')).toBe(true);
  });
});
