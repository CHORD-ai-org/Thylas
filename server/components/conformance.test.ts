import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandFail,
  commandOk,
  estimateUtf8Bytes,
  inspectComponent,
  type CommandDefinition,
  type ComponentDefinition,
  type ComponentHealthReport,
  type ComponentHealthState,
  type ComponentIndex,
  type ComponentInstance,
  type ComponentCard,
  type ComponentContract,
  type EventDefinition,
  type InspectFilter,
  type ProjectionSpec,
} from '../../src/lib/component.ts';
import { runComponentConformanceSuite } from './conformance.ts';
import { createIdempotencyStore } from './idempotency.ts';
import { ComponentRegistry, runCommandPipeline } from './registry.ts';
import {
  buildInstanceNamespace,
  createFileStateStore,
  createMemoryStateStore,
  type ScopedStateStore,
} from './storage.ts';

type DummyState = {
  version: number;
  items: string[];
  history: Record<number, string[]>;
};

type DummyConfig = {
  apiToken: string;
  initialItems: string[];
};

const DUMMY_COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'dummy.list',
    summary: 'List items currently stored in the dummy component.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'dummy.append',
    summary: 'Append an item to the dummy list with reversible undo.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['value'],
      properties: { value: { type: 'string', minLength: 1, maxLength: 100 } },
      additionalProperties: false,
    },
    errorCodes: ['invalid_input', 'conflict', 'degraded'],
  },
  {
    id: 'dummy.rollback',
    summary: 'Restore the dummy list back to a prior version.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['targetVersion'],
      properties: { targetVersion: { type: 'integer', minimum: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'dummy.slow',
    summary: 'Simulate a slow operation that respects AbortSignal.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'low' },
    inputSchema: {
      type: 'object',
      properties: { delayMs: { type: 'integer', minimum: 1, maximum: 5000 } },
    },
  },
];

const DUMMY_EVENTS: readonly EventDefinition[] = [
  {
    type: 'dummy.item_appended',
    summary: 'Emitted whenever an item is appended.',
    payloadSchema: { type: 'object', required: ['value', 'version'] },
    coalesceKey: 'version',
  },
];

const DUMMY_PROJECTION: ProjectionSpec = {
  rendererKind: 'dummy-list',
  slots: ['chip', 'card', 'inspector'],
  interactiveCommands: ['dummy.append', 'dummy.rollback'],
};

function makeDummyDefinition(hooks: {
  getDegraded: () => { degraded: boolean; reasonCode?: string };
}): ComponentDefinition<DummyConfig> {
  return {
    kind: 'test.dummy',
    version: '1.0.0',
    statefulness: 'stateful',
    origin: 'custom',
    configSchema: {
      type: 'object',
      required: ['apiToken', 'initialItems'],
      properties: {
        apiToken: { type: 'string', minLength: 1 },
        initialItems: { type: 'array', items: { type: 'string' } },
      },
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';
      const STATE_KEY = 'state';

      async function loadState(): Promise<DummyState> {
        const stored = await deps.readScopedState<DummyState>(STATE_KEY);
        if (stored) return stored;
        const init: DummyState = {
          version: 1,
          items: [...config.initialItems],
          history: { 1: [...config.initialItems] },
        };
        await deps.writeScopedState(STATE_KEY, init);
        return init;
      }

      async function getHealth(): Promise<ComponentHealthReport> {
        const checkedAt = deps.nowIso();
        if (lifecycleState === 'disposed' || lifecycleState === 'paused') {
          return { state: lifecycleState, checkedAt, reasonCode: `lifecycle_${lifecycleState}` };
        }
        const deg = hooks.getDegraded();
        if (deg.degraded) {
          return {
            state: 'degraded',
            checkedAt,
            reasonCode: deg.reasonCode ?? 'upstream_unavailable',
            message: 'Upstream dependency is temporarily unavailable',
          };
        }
        return { state: 'active', checkedAt };
      }

      function inspect(depth: 'L0'): ComponentCard;
      function inspect(depth: 'L1'): ComponentIndex;
      function inspect(depth: 'L2', filter?: InspectFilter): ComponentContract;
      function inspect(depth: 'L0' | 'L1' | 'L2', filter?: InspectFilter) {
        const deg = hooks.getDegraded();
        const health: ComponentHealthState =
          lifecycleState === 'paused' || lifecycleState === 'disposed'
            ? lifecycleState
            : deg.degraded
              ? 'degraded'
              : 'active';
        return inspectComponent({
          card: {
            id: meta.id,
            kind: 'test.dummy',
            version: '1.0.0',
            statefulness: 'stateful',
            origin: 'custom',
            scope: meta.scope,
            projectable: true,
            health,
            summary: 'Test dummy component for W1 conformance verification.',
            forWork: 'Verify Component base protocol invariants.',
            notFor: 'Production user data.',
            tags: ['test', 'dummy'],
          },
          commands: DUMMY_COMMANDS,
          emits: DUMMY_EVENTS,
          projection: DUMMY_PROJECTION,
          depth,
          filter,
        });
      }

      return {
        id: meta.id,
        kind: 'test.dummy',
        version: '1.0.0',

        inspect,

        health: getHealth,

        async snapshot<T = unknown>(options?: {
          selector?: Record<string, unknown>;
          budget?: { maxBytes?: number; maxItems?: number };
          ifNoneMatch?: string;
        }) {
          const state = await loadState();
          const revision = `v${state.version}`;
          if (options?.ifNoneMatch === revision) {
            return buildNotModifiedSnapshot({
              componentId: meta.id,
              revision,
              revisionStrength: 'strong',
              checkedAt: deps.nowIso(),
            });
          }

          let items = [...state.items];
          let truncated = false;
          const totalEstimatedBytes = estimateUtf8Bytes({ items: state.items });

          if (options?.budget?.maxItems !== undefined && items.length > options.budget.maxItems) {
            items = items.slice(0, options.budget.maxItems);
            truncated = true;
          }
          if (options?.budget?.maxBytes !== undefined) {
            while (items.length > 0 && estimateUtf8Bytes({ items }) > options.budget.maxBytes) {
              items.pop();
              truncated = true;
            }
          }

          return buildSnapshot({
            componentId: meta.id,
            revision,
            revisionStrength: 'strong',
            capturedAt: deps.nowIso(),
            data: { items } as T,
            truncated,
            ...(truncated ? { totalEstimatedBytes } : {}),
            ...(options?.selector ? { selector: options.selector } : {}),
          });
        },

        async execute<T = unknown>(commandId: string, args: Record<string, unknown>, ctx: Parameters<ComponentInstance['execute']>[2]) {
          return runCommandPipeline<T>({
            commands: DUMMY_COMMANDS,
            commandId,
            args,
            ctx,
            deps,
            getHealth,
            getRevision: async () => `v${(await loadState()).version}`,
            handler: async (cmd, signal) => {
              if (cmd.id === 'dummy.list') {
                const state = await loadState();
                return commandOk({ items: [...state.items], version: state.version } as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'dummy.append') {
                const state = await loadState();
                const prevVersion = state.version;
                const nextVersion = prevVersion + 1;
                const value = String(args.value);
                const nextItems = [...state.items, value];
                const nextState: DummyState = {
                  version: nextVersion,
                  items: nextItems,
                  history: { ...state.history, [nextVersion]: nextItems },
                };
                await deps.writeScopedState(STATE_KEY, nextState);
                return commandOk({ items: nextItems, version: nextVersion } as T, {
                  revision: `v${nextVersion}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'dummy.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: `v${nextVersion}`,
                    summary: `Revert back to v${prevVersion}`,
                  },
                  events: [
                    {
                      type: 'dummy.item_appended',
                      occurredAt: deps.nowIso(),
                      payload: { value, version: nextVersion },
                    },
                  ],
                });
              }

              if (cmd.id === 'dummy.rollback') {
                const state = await loadState();
                const targetVersion = Number(args.targetVersion);
                const targetItems = state.history[targetVersion];
                if (!targetItems) {
                  return commandFail('not_found', `Version ${targetVersion} not found`);
                }
                const prevVersion = state.version;
                const nextVersion = prevVersion + 1;
                const nextItems = [...targetItems];
                const nextState: DummyState = {
                  version: nextVersion,
                  items: nextItems,
                  history: { ...state.history, [nextVersion]: nextItems },
                };
                await deps.writeScopedState(STATE_KEY, nextState);
                return commandOk({ items: nextItems, version: nextVersion } as T, {
                  revision: `v${nextVersion}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'dummy.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: `v${nextVersion}`,
                  },
                });
              }

              if (cmd.id === 'dummy.slow') {
                const delayMs = typeof args.delayMs === 'number' ? args.delayMs : 250;
                await new Promise<void>((resolve, reject) => {
                  const t = setTimeout(resolve, delayMs);
                  signal.addEventListener(
                    'abort',
                    () => {
                      clearTimeout(t);
                      reject(new Error('aborted'));
                    },
                    { once: true },
                  );
                });
                return commandOk({ done: true } as T);
              }

              return commandFail('not_found', `Unhandled command "${cmd.id}"`);
            },
          });
        },

        async lifecycle(action) {
          if (action === 'init' || action === 'resume') {
            await loadState();
            lifecycleState = 'active';
          } else if (action === 'pause') {
            lifecycleState = 'paused';
          } else if (action === 'dispose') {
            lifecycleState = 'disposed';
          }
          deps.emitHealthTransition?.(await getHealth());
        },
      };
    },
  };
}

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'thylas-comp-w1-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function createDummyHarnessFactory(makeStore: () => { store: ScopedStateStore; cleanup?: () => Promise<void> }) {
  return async () => {
    let degraded = false;
    const canary = 'sk-canary-never-leak-9f8e7d6c';
    const { store, cleanup } = makeStore();
    const registry = new ComponentRegistry({ stateStore: store });
    registry.register(makeDummyDefinition({ getDegraded: () => ({ degraded, reasonCode: 'oauth_revoked' }) }));
    const instance = await registry.instantiate<DummyConfig>({
      id: 'cmp-dummy-1',
      kind: 'test.dummy',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: { apiToken: canary, initialItems: ['alpha', 'beta', 'gamma'] },
    });

    return {
      instance,
      secretCanaries: [canary],
      readCall: { commandId: 'dummy.list', args: {} },
      simulateDegraded: async () => {
        degraded = true;
        return {
          expectedState: 'degraded' as const,
          expectedReasonCode: 'oauth_revoked',
          restore: async () => {
            degraded = false;
          },
        };
      },
      tightSnapshotOptions: { budget: { maxItems: 1 } },
      mutation: {
        makeWriteCall: (step: number) => ({ commandId: 'dummy.append', args: { value: `item-${step}` } }),
        conflictingCall: { commandId: 'dummy.append', args: { value: 'different-item' } },
      },
      slowCall: { commandId: 'dummy.slow', args: { delayMs: 400 } },
      cleanup,
    };
  };
}

runComponentConformanceSuite('DummyStateful (memory store)', createDummyHarnessFactory(() => ({ store: createMemoryStateStore() })));

runComponentConformanceSuite(
  'DummyStateful (atomic file store)',
  createDummyHarnessFactory(() => {
    const dir = makeTempDir();
    return {
      store: createFileStateStore(dir),
      cleanup: async () => {
        rmSync(dir, { recursive: true, force: true });
      },
    };
  }),
);

describe('W1 runtime units (storage, idempotency, registry)', () => {
  it('isolates scoped namespaces and rejects path traversal segments', async () => {
    const store = createMemoryStateStore();
    const nsA = buildInstanceNamespace('cmp-a', { kind: 'workspace', workspaceId: 'ws-1' });
    const nsB = buildInstanceNamespace('cmp-a', { kind: 'workspace', workspaceId: 'ws-2' });
    expect(nsA).not.toBe(nsB);

    await store.write(nsA, 'doc', { value: 'ws-1-only' });
    expect(await store.read(nsB, 'doc')).toBeNull();
    await expect(store.write('../escape', 'doc', { bad: true })).rejects.toThrow();
    await expect(store.read(nsA, '../secret')).rejects.toThrow();
  });

  it('expires old idempotency receipts according to TTL', async () => {
    const store = createMemoryStateStore();
    const idem = createIdempotencyStore(store, { ttlMs: 1_000 });
    const baseMs = Date.parse('2026-12-30T00:00:00.000Z');
    await idem.save('ns-1', 'cmd.a', 'k-1', 'hash-a', commandOk({ ok: 1 }), new Date(baseMs).toISOString());

    expect(await idem.get('ns-1', 'cmd.a', 'k-1', baseMs + 500)).not.toBeNull();
    expect(await idem.get('ns-1', 'cmd.a', 'k-1', baseMs + 2_000)).toBeNull();
  });

  it('validates configSchema, rejects duplicate kinds/ids, and forwards health transitions', async () => {
    const transitions: string[] = [];
    const registry = new ComponentRegistry({
      onHealthTransition: (evt) => transitions.push(`${evt.instanceId}:${evt.report.state}`),
    });
    const def = makeDummyDefinition({ getDegraded: () => ({ degraded: false }) });
    registry.register(def);
    expect(() => registry.register(def)).toThrow(/duplicate definition/);

    await expect(
      registry.instantiate({
        id: 'bad-cfg',
        kind: 'test.dummy',
        scope: { kind: 'global' },
        config: { apiToken: '' },
      }),
    ).rejects.toThrow(/invalid config/);

    const inst = await registry.instantiate<DummyConfig>({
      id: 'cmp-ok',
      kind: 'test.dummy',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: { apiToken: 'tok', initialItems: ['one'] },
    });
    expect(registry.list({ projectableOnly: true }).map((c) => c.id)).toEqual(['cmp-ok']);
    expect(registry.list({ scope: { kind: 'workspace', workspaceId: 'ws-2' } })).toEqual([]);
    await inst.lifecycle('pause');
    expect(transitions).toEqual(['cmp-ok:active', 'cmp-ok:paused']);
    await expect(
      registry.instantiate<DummyConfig>({
        id: 'cmp-ok',
        kind: 'test.dummy',
        scope: { kind: 'workspace', workspaceId: 'ws-1' },
        config: { apiToken: 'tok', initialItems: [] },
      }),
    ).rejects.toThrow(/duplicate instance/);
    expect(await registry.remove('cmp-ok', { dispose: true })).toBe(true);
    expect(registry.get('cmp-ok')).toBeUndefined();
  });
});
