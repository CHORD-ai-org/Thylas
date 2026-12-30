import { describe, expect, it } from 'vitest';
import { actorKey, type Actor } from '../src/lib/bus.ts';
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandOk,
  inspectComponent,
  type CommandDefinition,
  type ComponentDefinition,
  type ComponentInstance,
} from '../src/lib/component.ts';
import type { LiveIntegrationStatus } from '../src/lib/integrations.ts';
import { createAggregateManager } from './aggregates/manager.ts';
import { PURPOSE_SPACE_AGGREGATE_TEMPLATE } from './aggregates/templates/purposeSpace.ts';
import { WORKSPACE_AGGREGATE_TEMPLATE } from './aggregates/templates/workspace.ts';
import { WORK_THREAD_AGGREGATE_TEMPLATE } from './aggregates/templates/workThread.ts';
import { createThylasBus } from './bus/bus.ts';
import { createGoogleCalendarDefinition } from './components/connectors/googleCalendar.ts';
import { createFilesDefinition } from './components/core/files.ts';
import { createNoteDefinition } from './components/core/note.ts';
import { createPurposeDocDefinition } from './components/core/purposeDoc.ts';
import { createThreadDefinition } from './components/core/thread.ts';
import { ComponentRegistry } from './components/registry.ts';

function makeExternalMcpStub(): ComponentDefinition {
  const commands: CommandDefinition[] = [
    {
      id: 'mcp.github.create_pr',
      summary: 'Conservative external irreversible MCP tool.',
      mode: 'mutate',
      effect: { mutation: 'external', reversibility: 'irreversible', idempotency: 'non_idempotent', cost: 'medium' },
      inputSchema: { type: 'object', required: ['title'], properties: { title: { type: 'string' } } },
    },
  ];
  return {
    kind: 'mcp.github',
    version: '1.0.0',
    statefulness: 'reference-backed',
    origin: 'mcp-bridged',
    configSchema: { type: 'object', properties: {} },
    create(meta, _cfg, deps): ComponentInstance {
      return {
        id: meta.id,
        kind: 'mcp.github',
        version: '1.0.0',
        inspect(depth: 'L0' | 'L1' | 'L2', filter?: { commandIds?: string[]; eventTypes?: string[] }) {
          return inspectComponent({
            card: {
              id: meta.id,
              kind: 'mcp.github',
              version: '1.0.0',
              statefulness: 'reference-backed',
              origin: 'mcp-bridged',
              scope: meta.scope,
              projectable: true,
              health: 'active',
              summary: 'Stubbed GitHub MCP bridge',
              forWork: 'Creating PRs (requires gate)',
              notFor: 'Local file management',
              tags: ['mcp', 'github'],
            },
            commands,
            emits: [],
            depth,
            filter,
          }) as never;
        },
        health: async () => ({ state: 'active', checkedAt: deps.nowIso() }),
        snapshot: async <T = unknown>(opts?: { ifNoneMatch?: string }) =>
          opts?.ifNoneMatch === 'weak:gh-1'
            ? buildNotModifiedSnapshot({ componentId: meta.id, revision: 'weak:gh-1', revisionStrength: 'weak', checkedAt: deps.nowIso() })
            : buildSnapshot({ componentId: meta.id, revision: 'weak:gh-1', revisionStrength: 'weak', capturedAt: deps.nowIso(), data: { repo: 'thylas' } as T }),
        execute: async <T = unknown>(_cmdId: string, args: Record<string, unknown>) =>
          commandOk({ prNumber: 42, title: args.title } as T, { revision: 'weak:gh-2', revisionStrength: 'weak' }),
        lifecycle: async () => {},
      };
    },
  };
}

describe('Line 1 CBA Kernel — Full End-to-End Smoke Test', () => {
  it('runs workspace + purpose-space + work-thread + ifNoneMatch + undo + gate/lease + gcal degradation + in-place Move UP', async () => {
    let gcalStatus: LiveIntegrationStatus = 'connected';
    const tokenCanary = 'ya29.E2E_CANARY_TOKEN_NEVER_LEAK';
    const human: Extract<Actor, { kind: 'human' }> = { kind: 'human', userId: 'founder', role: 'owner' };
    const cw: Actor = { kind: 'coworker', coworkerId: 'cw-research', runId: 'run-e2e' };

    const registry = new ComponentRegistry();
    registry.register(createFilesDefinition());
    registry.register(createNoteDefinition());
    registry.register(createThreadDefinition());
    registry.register(createPurposeDocDefinition());
    registry.register(
      createGoogleCalendarDefinition({
        getConnectionState: async () => ({ configured: true, status: gcalStatus }),
        getAccessToken: async () => tokenCanary,
        fetcher: async () => new Response(JSON.stringify({ items: [{ id: 'primary', summary: 'Work', primary: true }] }), { status: 200 }),
      }),
    );
    registry.register(makeExternalMcpStub());

    let managerRef: ReturnType<typeof createAggregateManager> | null = null;
    const bus = createThylasBus({
      registry,
      defaultPolicyProfile: 'balanced',
      grantResolver: {
        getSelfGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'global' } }],
        getWorkspaceGrants: () => [{ target: '*', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-main' } }],
        getAggregateGrantEnvelope: (aggId) => managerRef?.getAggregateGrantEnvelope(aggId) ?? [],
      },
    });
    const manager = createAggregateManager({ registry, bus });
    managerRef = manager;

    manager.registerTemplate(WORKSPACE_AGGREGATE_TEMPLATE);
    manager.registerTemplate(PURPOSE_SPACE_AGGREGATE_TEMPLATE);
    manager.registerTemplate(WORK_THREAD_AGGREGATE_TEMPLATE);

    // Instantiate built-in components
    await registry.instantiate({ id: 'files-main', kind: 'core.files', scope: { kind: 'workspace', workspaceId: 'ws-main' }, config: { workspaceId: 'ws-main' } });
    await registry.instantiate({
      id: 'purpose-main',
      kind: 'core.purpose-doc',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      config: { workspaceId: 'ws-main', projectId: 'proj-alpha', initialPurpose: 'Verify Line 1 CBA kernel' },
    });
    await registry.instantiate({
      id: 'note-summary',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      config: { workspaceId: 'ws-main', title: 'Summary', initialBody: 'v1 summary' },
    });
    await registry.instantiate({
      id: 'thread-alpha',
      kind: 'core.thread',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      config: {
        workspaceId: 'ws-main',
        title: 'Alpha Investigation',
        initialMessages: [{ id: 'm1', role: 'user', content: 'Investigate Q4 dip', createdAt: '2026-12-30T00:00:00Z' }],
      },
    });
    await registry.instantiate({
      id: 'note-contract',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      config: { workspaceId: 'ws-main', title: 'Work Contract', initialBody: 'Deliver root-cause report.' },
    });
    await registry.instantiate({
      id: 'note-record',
      kind: 'core.note',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      config: { workspaceId: 'ws-main', title: 'Work Record', initialBody: '' },
    });
    await registry.instantiate({
      id: 'gcal-main',
      kind: 'connector.google-calendar',
      scope: { kind: 'workspace', workspaceId: 'ws-main' },
      config: { integrationId: 'int-main' },
    });
    await registry.instantiate({
      id: 'mcp-gh',
      kind: 'mcp.github',
      scope: { kind: 'workspace', workspaceId: 'ws-main' },
      config: {},
    });

    // Assemble aggregates
    await manager.instantiate({
      id: 'ps-alpha',
      templateKind: 'agg.purpose-space',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      initialMembers: [{ slot: 'doc', targetId: 'purpose-main', targetType: 'component' }],
      actor: human,
    });
    await manager.instantiate({
      id: 'wt-alpha',
      templateKind: 'agg.work-thread',
      scope: { kind: 'project', workspaceId: 'ws-main', projectId: 'proj-alpha' },
      initialMembers: [
        { slot: 'dialogue', targetId: 'thread-alpha', targetType: 'component' },
        { slot: 'purposeRef', targetId: 'ps-alpha', targetType: 'aggregate' },
      ],
      wiringGrantEnvelope: [{ target: '*', allow: ['*'], scope: { kind: 'workspace', workspaceId: 'ws-main' } }],
      actor: human,
    });
    await manager.instantiate({
      id: 'ws-main-agg',
      templateKind: 'agg.workspace',
      scope: { kind: 'workspace', workspaceId: 'ws-main' },
      initialMembers: [
        { slot: 'files', targetId: 'files-main', targetType: 'component' },
        { slot: 'notes', targetId: 'note-summary', targetType: 'component' },
        { slot: 'connectors', targetId: 'gcal-main', targetType: 'component' },
        { slot: 'connectors', targetId: 'mcp-gh', targetType: 'component' },
        { slot: 'purposeSpaces', targetId: 'ps-alpha', targetType: 'aggregate' },
        { slot: 'workThreads', targetId: 'wt-alpha', targetType: 'aggregate' },
      ],
      actor: human,
    });

    // 1. ifNoneMatch zero-payload freshness probe
    const pSnap1 = await bus.snapshot('purpose-main', undefined, cw);
    expect(pSnap1.ok && !pSnap1.snapshot.notModified).toBe(true);
    if (!pSnap1.ok || pSnap1.snapshot.notModified) return;
    const pProbe = await bus.snapshot('purpose-main', { ifNoneMatch: pSnap1.snapshot.revision }, cw);
    expect(pProbe.ok && pProbe.snapshot.notModified).toBe(true);

    // 2. OPTIMISTIC_UNDO write & rollback without blocking
    const edit = await bus.invoke({
      actor: cw,
      targetId: 'note-summary',
      commandId: 'note.update_section',
      args: { body: 'coworker draft v2' },
      idempotencyKey: 'e2e-note-1',
      traceId: 't-e2e-1',
      correlationId: 'c-e2e-1',
    });
    expect(edit.status).toBe('executed');
    if (edit.status !== 'executed' || !edit.undoId) return;
    const undone = await bus.undo(edit.undoId, human);
    expect(undone.ok).toBe(true);

    // 3. HARD_GATE + ScopedLease on external irreversible MCP call
    const pr1 = await bus.invoke({
      actor: cw,
      targetId: 'mcp-gh',
      commandId: 'mcp.github.create_pr',
      args: { title: 'Draft PR 1' },
      idempotencyKey: 'e2e-pr-1',
      traceId: 't-e2e-pr-1',
      correlationId: 'c-e2e-pr',
    });
    expect(pr1.status).toBe('pending_gate');
    if (pr1.status !== 'pending_gate') return;
    const resolved = await bus.resolveGate(
      pr1.gateId,
      {
        decision: 'approve_with_lease',
        lease: {
          actorId: actorKey(cw),
          targetFilter: { componentId: 'mcp-gh' },
          commandIds: ['mcp.github.create_pr'],
          scope: { kind: 'workspace', workspaceId: 'ws-main' },
          maxUses: 2,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      },
      human,
    );
    expect(resolved.status).toBe('executed');
    const pr2 = await bus.invoke({
      actor: cw,
      targetId: 'mcp-gh',
      commandId: 'mcp.github.create_pr',
      args: { title: 'Draft PR 2' },
      idempotencyKey: 'e2e-pr-2',
      traceId: 't-e2e-pr-2',
      correlationId: 'c-e2e-pr',
    });
    expect(pr2.status).toBe('executed');

    // 4. External Google Calendar degrades gracefully without breaking workspace
    gcalStatus = 'revoked';
    const wsHealth = await manager.health('ws-main-agg');
    expect(wsHealth.state).toBe('active_degraded_optional');
    expect(JSON.stringify(wsHealth)).not.toContain(tokenCanary);

    // 5. In-place Move UP mounts contract & record without losing dialogue history
    const beforeThread = await bus.snapshot('thread-alpha', undefined, human);
    await manager.attachMember('wt-alpha', { slot: 'contract', targetId: 'note-contract', targetType: 'component' }, human);
    await manager.attachMember('wt-alpha', { slot: 'record', targetId: 'note-record', targetType: 'component' }, human);
    const afterThread = await bus.snapshot('thread-alpha', undefined, human);
    expect(beforeThread.ok && afterThread.ok).toBe(true);
    if (beforeThread.ok && afterThread.ok && !beforeThread.snapshot.notModified && !afterThread.snapshot.notModified) {
      expect(afterThread.snapshot.contentHash).toBe(beforeThread.snapshot.contentHash);
    }

    // Facade executes cleanly via Bus
    const facadeRes = await manager.invokeFacade('wt-alpha', 'work_thread.bind_and_snapshot', {
      componentId: 'purpose-main',
      snapshotId: 'snap-e2e-1',
      summary: 'After Move UP convergence',
    }, human, {
      idempotencyKey: 'e2e-facade-1',
      traceId: 't-e2e-facade',
      correlationId: 'c-e2e-facade',
    });
    expect(facadeRes.status).toBe('executed');

    // Wiring rule reacted to snapshot and logged to record note
    const audit = await bus.queryAuditLog({ correlationId: 'c-e2e-facade' });
    expect(audit.some((e) => e.targetId === 'note-record' && e.commandId === 'note.propose_edit')).toBe(true);
  });
});
