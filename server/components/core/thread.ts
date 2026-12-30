/// <reference types="node" />
/**
 * `core.thread` — Native stateful Component for persistent work threads (Line 1 · W2).
 *
 * Manages messages, explicit context bindings, append-only context snapshots,
 * and archive/reopen lifecycle with strong monotonic revisions.
 */
import {
  buildNotModifiedSnapshot,
  buildSnapshot,
  commandFail,
  commandOk,
  estimateUtf8Bytes,
  inspectComponent,
  type CommandDefinition,
  type CommandExecutionContext,
  type ComponentCard,
  type ComponentContract,
  type ComponentDefinition,
  type ComponentHealthReport,
  type ComponentHealthState,
  type ComponentIndex,
  type ComponentInstance,
  type EventDefinition,
  type InspectFilter,
  type ProjectionSpec,
  type SnapshotOptions,
} from '../../../src/lib/component.ts';
import { runCommandPipeline } from '../registry.ts';

const STATE_KEY = 'thread_state';

export type ThreadMessageEntry = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
};

export type ThreadBindingEntry = {
  componentId: string;
  label?: string;
  selector?: Record<string, unknown>;
  boundAt: string;
};

export type ThreadSnapshotRecord = {
  snapshotId: string;
  summary: string;
  bindingIds: string[];
  capturedAt: string;
};

type ThreadState = {
  version: number;
  title: string;
  archived: boolean;
  messages: ThreadMessageEntry[];
  bindings: ThreadBindingEntry[];
  capturedSnapshots: ThreadSnapshotRecord[];
};

export type ThreadConfig = {
  workspaceId: string;
  title: string;
  initialMessages?: ThreadMessageEntry[];
  initialBindings?: ThreadBindingEntry[];
};

export type ThreadHooks = {
  checkHealth?: () => { state: 'active' | 'degraded' | 'unavailable'; reasonCode?: string; message?: string };
};

const COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'thread.read_messages',
    summary: 'Read messages and bindings in this thread.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } },
      additionalProperties: false,
    },
  },
  {
    id: 'thread.bind_context',
    summary: 'Explicitly bind a Component reference into this thread context.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['componentId'],
      properties: {
        componentId: { type: 'string', minLength: 1 },
        label: { type: 'string' },
        selector: { type: 'object' },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'thread.unbind_context',
    summary: 'Remove a previously bound Component reference from this thread.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['componentId'],
      properties: { componentId: { type: 'string', minLength: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'thread.capture_snapshot',
    summary: 'Append an immutable context snapshot audit record.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'irreversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['snapshotId', 'summary'],
      properties: {
        snapshotId: { type: 'string', minLength: 1 },
        summary: { type: 'string', minLength: 1, maxLength: 2000 },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'thread.archive',
    summary: 'Archive this thread while keeping its history readable.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'thread.reopen',
    summary: 'Reopen a previously archived thread.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const EVENTS: readonly EventDefinition[] = [
  {
    type: 'thread.context_bound',
    summary: 'Emitted when a Component is explicitly bound to this thread.',
    payloadSchema: { type: 'object', required: ['componentId'] },
    coalesceKey: 'componentId',
  },
  {
    type: 'thread.context_unbound',
    summary: 'Emitted when a Component binding is removed from this thread.',
    payloadSchema: { type: 'object', required: ['componentId'] },
    coalesceKey: 'componentId',
  },
  {
    type: 'thread.snapshot_captured',
    summary: 'Emitted when an immutable context snapshot is captured.',
    payloadSchema: { type: 'object', required: ['snapshotId'] },
    coalesceKey: 'snapshotId',
  },
  {
    type: 'thread.archived',
    summary: 'Emitted when the thread is archived.',
    payloadSchema: { type: 'object' },
  },
  {
    type: 'thread.reopened',
    summary: 'Emitted when the thread is reopened.',
    payloadSchema: { type: 'object' },
  },
];

const PROJECTION: ProjectionSpec = {
  rendererKind: 'thread-stream',
  slots: ['chip', 'card', 'panel', 'inspector'],
  interactiveCommands: ['thread.bind_context', 'thread.unbind_context', 'thread.archive', 'thread.reopen'],
};

function extractDomainContent(state: ThreadState) {
  return {
    title: state.title,
    archived: state.archived,
    messages: state.messages.map((m) => ({ ...m })),
    bindings: state.bindings.map((b) => ({ ...b })),
    capturedSnapshots: state.capturedSnapshots.map((s) => ({ ...s })),
  };
}

export function createThreadDefinition(hooks?: ThreadHooks): ComponentDefinition<ThreadConfig> {
  return {
    kind: 'core.thread',
    version: '1.0.0',
    statefulness: 'stateful',
    origin: 'native',
    configSchema: {
      type: 'object',
      required: ['workspaceId', 'title'],
      properties: {
        workspaceId: { type: 'string', minLength: 1 },
        title: { type: 'string', minLength: 1, maxLength: 200 },
        initialMessages: { type: 'array' },
        initialBindings: { type: 'array' },
      },
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';

      async function loadState(): Promise<ThreadState> {
        const stored = await deps.readScopedState<ThreadState>(STATE_KEY);
        if (stored) return stored;
        const init: ThreadState = {
          version: 1,
          title: config.title,
          archived: false,
          messages: (config.initialMessages ?? []).map((m) => ({ ...m })),
          bindings: (config.initialBindings ?? []).map((b) => ({ ...b })),
          capturedSnapshots: [],
        };
        await deps.writeScopedState(STATE_KEY, init);
        return init;
      }

      async function getHealth(): Promise<ComponentHealthReport> {
        const checkedAt = deps.nowIso();
        if (lifecycleState === 'paused' || lifecycleState === 'disposed') {
          return { state: lifecycleState, checkedAt, reasonCode: `lifecycle_${lifecycleState}` };
        }
        const ext = hooks?.checkHealth?.();
        if (ext && ext.state !== 'active') {
          return {
            state: ext.state,
            checkedAt,
            reasonCode: ext.reasonCode ?? ext.state,
            message: ext.message ?? `Thread component is ${ext.state}`,
          };
        }
        return { state: 'active', checkedAt };
      }

      function inspect(depth: 'L0'): ComponentCard;
      function inspect(depth: 'L1'): ComponentIndex;
      function inspect(depth: 'L2', filter?: InspectFilter): ComponentContract;
      function inspect(depth: 'L0' | 'L1' | 'L2', filter?: InspectFilter) {
        const ext = hooks?.checkHealth?.();
        const health: ComponentHealthState =
          lifecycleState === 'paused' || lifecycleState === 'disposed'
            ? lifecycleState
            : ext && ext.state !== 'active'
              ? ext.state
              : 'active';
        return inspectComponent({
          card: {
            id: meta.id,
            kind: 'core.thread',
            version: '1.0.0',
            statefulness: 'stateful',
            origin: 'native',
            scope: meta.scope,
            projectable: true,
            health,
            summary: 'Persistent conversation thread with explicit context bindings and audit snapshots.',
            forWork: 'Hosting work dialogue, binding explicit Component references, and recording snapshots.',
            notFor: 'Bulk binary file storage across unrelated projects.',
            tags: ['thread', 'dialogue', 'core'],
          },
          commands: COMMANDS,
          emits: EVENTS,
          projection: PROJECTION,
          depth,
          filter,
        });
      }

      return {
        id: meta.id,
        kind: 'core.thread',
        version: '1.0.0',
        inspect,
        health: getHealth,

        async snapshot<T = unknown>(options?: SnapshotOptions) {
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

          const content = extractDomainContent(state);
          const totalEstimatedBytes = estimateUtf8Bytes(content);
          let truncated = false;

          if (options?.budget?.maxItems !== undefined && content.messages.length > options.budget.maxItems) {
            content.messages = content.messages.slice(-options.budget.maxItems);
            truncated = true;
          }
          if (options?.budget?.maxBytes !== undefined) {
            while (content.messages.length > 0 && estimateUtf8Bytes(content) > options.budget.maxBytes) {
              content.messages.shift();
              truncated = true;
            }
            if (estimateUtf8Bytes(content) > options.budget.maxBytes) {
              truncated = true;
            }
          }

          return buildSnapshot({
            componentId: meta.id,
            revision,
            revisionStrength: 'strong',
            capturedAt: deps.nowIso(),
            data: content as T,
            truncated,
            ...(truncated ? { totalEstimatedBytes } : {}),
            ...(options?.selector ? { selector: options.selector } : {}),
          });
        },

        async execute<T = unknown>(
          commandId: string,
          args: Record<string, unknown>,
          ctx: CommandExecutionContext,
        ) {
          return runCommandPipeline<T>({
            commands: COMMANDS,
            commandId,
            args,
            ctx,
            deps,
            getHealth,
            getRevision: async () => `v${(await loadState()).version}`,
            handler: async (cmd) => {
              const now = deps.nowIso();
              const state = await loadState();

              if (cmd.id === 'thread.read_messages') {
                const limit = typeof args.limit === 'number' ? args.limit : state.messages.length;
                return commandOk(
                  {
                    messages: state.messages.slice(-limit).map((m) => ({ ...m })),
                    bindings: state.bindings.map((b) => ({ ...b })),
                  } as T,
                  { revision: `v${state.version}`, revisionStrength: 'strong' },
                );
              }

              if (cmd.id === 'thread.bind_context') {
                const componentId = String(args.componentId);
                if (state.bindings.some((b) => b.componentId === componentId)) {
                  return commandFail('conflict', `Component "${componentId}" is already bound`, {
                    reasonCode: 'already_bound',
                    currentRevision: `v${state.version}`,
                  });
                }
                const entry: ThreadBindingEntry = {
                  componentId,
                  ...(typeof args.label === 'string' ? { label: args.label } : {}),
                  ...(args.selector ? { selector: structuredClone(args.selector as Record<string, unknown>) } : {}),
                  boundAt: now,
                };
                const next: ThreadState = {
                  ...state,
                  version: state.version + 1,
                  bindings: [...state.bindings, entry],
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk(entry as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'thread.unbind_context',
                    args: { componentId },
                    expectedRevision: nextRev,
                    summary: `Unbind ${componentId}`,
                  },
                  events: [
                    { type: 'thread.context_bound', occurredAt: now, payload: { componentId } },
                  ],
                });
              }

              if (cmd.id === 'thread.unbind_context') {
                const componentId = String(args.componentId);
                const existing = state.bindings.find((b) => b.componentId === componentId);
                if (!existing) {
                  return commandFail('not_found', `Binding "${componentId}" not found`);
                }
                const next: ThreadState = {
                  ...state,
                  version: state.version + 1,
                  bindings: state.bindings.filter((b) => b.componentId !== componentId),
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk({ componentId } as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'thread.bind_context',
                    args: {
                      componentId: existing.componentId,
                      ...(existing.label ? { label: existing.label } : {}),
                      ...(existing.selector ? { selector: existing.selector } : {}),
                    },
                    expectedRevision: nextRev,
                    summary: `Re-bind ${componentId}`,
                  },
                  events: [
                    { type: 'thread.context_unbound', occurredAt: now, payload: { componentId } },
                  ],
                });
              }

              if (cmd.id === 'thread.capture_snapshot') {
                const snap: ThreadSnapshotRecord = {
                  snapshotId: String(args.snapshotId),
                  summary: String(args.summary),
                  bindingIds: state.bindings.map((b) => b.componentId),
                  capturedAt: now,
                };
                const next: ThreadState = {
                  ...state,
                  version: state.version + 1,
                  capturedSnapshots: [...state.capturedSnapshots, snap],
                };
                await deps.writeScopedState(STATE_KEY, next);
                return commandOk(snap as T, {
                  revision: `v${next.version}`,
                  revisionStrength: 'strong',
                  events: [
                    {
                      type: 'thread.snapshot_captured',
                      occurredAt: now,
                      payload: { snapshotId: snap.snapshotId },
                    },
                  ],
                });
              }

              if (cmd.id === 'thread.archive') {
                const next: ThreadState = { ...state, version: state.version + 1, archived: true };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk({ archived: true } as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: { commandId: 'thread.reopen', args: {}, expectedRevision: nextRev },
                  events: [{ type: 'thread.archived', occurredAt: now, payload: {} }],
                });
              }

              if (cmd.id === 'thread.reopen') {
                const next: ThreadState = { ...state, version: state.version + 1, archived: false };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk({ archived: false } as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: { commandId: 'thread.archive', args: {}, expectedRevision: nextRev },
                  events: [{ type: 'thread.reopened', occurredAt: now, payload: {} }],
                });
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
