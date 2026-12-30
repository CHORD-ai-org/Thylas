/// <reference types="node" />
/**
 * `core.files` — Native Component for workspace file metadata and bounded slices
 * aligned with `src/lib/files.ts` (`FileDto`) (Line 1 · W2).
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
import { fileKindFromName } from '../../../src/lib/files.ts';
import { runCommandPipeline } from '../registry.ts';

const STATE_KEY = 'files_index';

export type ComponentFileItem = {
  id: string;
  folderId: string | null;
  name: string;
  kind: string;
  sizeBytes: number;
  updatedAt: string;
  textContent?: string;
};

type FilesState = {
  version: number;
  items: ComponentFileItem[];
};

export type FilesConfig = {
  workspaceId: string;
  initialFiles?: ComponentFileItem[];
};

export type FilesHooks = {
  checkHealth?: () => { state: 'active' | 'degraded' | 'unavailable'; reasonCode?: string; message?: string };
};

const COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'files.list',
    summary: 'List file metadata entries in this workspace.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: {
      type: 'object',
      properties: { folderId: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    id: 'files.stat',
    summary: 'Inspect metadata for a single file entry.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['fileId'],
      properties: { fileId: { type: 'string', minLength: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'files.read_slice',
    summary: 'Read a bounded UTF-8 slice of a text file by offset and maxBytes.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['fileId'],
      properties: {
        fileId: { type: 'string', minLength: 1 },
        offset: { type: 'integer', minimum: 0 },
        maxBytes: { type: 'integer', minimum: 1, maximum: 65_536 },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'files.rename',
    summary: 'Rename a file entry and return a reversible rename handle.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['fileId', 'name'],
      properties: {
        fileId: { type: 'string', minLength: 1 },
        name: { type: 'string', minLength: 1, maxLength: 255 },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'files.move',
    summary: 'Move a file entry to a different folder (or root when folderId is omitted/empty).',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['fileId'],
      properties: {
        fileId: { type: 'string', minLength: 1 },
        folderId: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
];

const EVENTS: readonly EventDefinition[] = [
  {
    type: 'files.item_added',
    summary: 'Emitted when a file entry is added to the index.',
    payloadSchema: { type: 'object', required: ['fileId', 'name'] },
    coalesceKey: 'fileId',
  },
  {
    type: 'files.item_updated',
    summary: 'Emitted when a file entry is moved or updated.',
    payloadSchema: { type: 'object', required: ['fileId'] },
    coalesceKey: 'fileId',
  },
  {
    type: 'files.item_renamed',
    summary: 'Emitted when a file entry is renamed.',
    payloadSchema: { type: 'object', required: ['fileId', 'fromName', 'toName'] },
    coalesceKey: 'fileId',
  },
  {
    type: 'files.item_removed',
    summary: 'Emitted when a file entry is removed.',
    payloadSchema: { type: 'object', required: ['fileId'] },
    coalesceKey: 'fileId',
  },
];

const PROJECTION: ProjectionSpec = {
  rendererKind: 'file-shelf',
  slots: ['chip', 'card', 'panel', 'inspector'],
  slotConfigs: {
    card: { maxItems: 6 },
    panel: { maxItems: 50 },
  },
  interactiveCommands: ['files.rename', 'files.move'],
};

function publicMetadata(item: ComponentFileItem) {
  return {
    id: item.id,
    folderId: item.folderId,
    name: item.name,
    kind: item.kind,
    sizeBytes: item.sizeBytes,
  };
}

export function createFilesDefinition(hooks?: FilesHooks): ComponentDefinition<FilesConfig> {
  return {
    kind: 'core.files',
    version: '1.0.0',
    statefulness: 'reference-backed',
    origin: 'native',
    configSchema: {
      type: 'object',
      required: ['workspaceId'],
      properties: {
        workspaceId: { type: 'string', minLength: 1 },
        initialFiles: { type: 'array' },
      },
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';

      async function loadState(): Promise<FilesState> {
        const stored = await deps.readScopedState<FilesState>(STATE_KEY);
        if (stored) return stored;
        const init: FilesState = {
          version: 1,
          items: (config.initialFiles ?? []).map((f) => ({ ...f })),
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
            message: ext.message ?? `Files component is ${ext.state}`,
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
            kind: 'core.files',
            version: '1.0.0',
            statefulness: 'reference-backed',
            origin: 'native',
            scope: meta.scope,
            projectable: true,
            health,
            summary: 'Index, slice-read, rename, and organize workspace files.',
            forWork: 'Listing workspace files and reading bounded text slices by offset.',
            notFor: 'Full-text vector search indexing across external drives.',
            tags: ['files', 'library', 'core'],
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
        kind: 'core.files',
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

          let items = state.items.map(publicMetadata);
          if (options?.selector && typeof options.selector.folderId === 'string') {
            items = items.filter((f) => f.folderId === options.selector?.folderId);
          }

          const totalEstimatedBytes = estimateUtf8Bytes({ items });
          let truncated = false;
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

              if (cmd.id === 'files.list') {
                const filtered =
                  typeof args.folderId === 'string'
                    ? state.items.filter((f) => f.folderId === args.folderId)
                    : state.items;
                return commandOk({ items: filtered.map(publicMetadata) } as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'files.stat') {
                const file = state.items.find((f) => f.id === args.fileId);
                if (!file) return commandFail('not_found', `File "${String(args.fileId)}" not found`);
                return commandOk(publicMetadata(file) as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'files.read_slice') {
                const file = state.items.find((f) => f.id === args.fileId);
                if (!file) return commandFail('not_found', `File "${String(args.fileId)}" not found`);
                const raw = file.textContent ?? '';
                const buf = Buffer.from(raw, 'utf8');
                const offset = typeof args.offset === 'number' ? Math.max(0, args.offset) : 0;
                const maxBytes = typeof args.maxBytes === 'number' ? args.maxBytes : 4_096;
                const sliceBuf = buf.subarray(offset, offset + maxBytes);
                const truncated = offset + maxBytes < buf.byteLength;
                return commandOk(
                  {
                    fileId: file.id,
                    offset,
                    totalBytes: buf.byteLength,
                    truncated,
                    content: sliceBuf.toString('utf8'),
                  } as T,
                  { revision: `v${state.version}`, revisionStrength: 'strong' },
                );
              }

              if (cmd.id === 'files.rename') {
                const idx = state.items.findIndex((f) => f.id === args.fileId);
                if (idx === -1) return commandFail('not_found', `File "${String(args.fileId)}" not found`);
                const prev = state.items[idx]!;
                const nextName = String(args.name).trim();
                if (!nextName) return commandFail('invalid_input', 'File name cannot be empty');
                const nextItems = state.items.map((f, i) =>
                  i === idx
                    ? {
                        ...f,
                        name: nextName,
                        kind: fileKindFromName(nextName) ?? f.kind,
                        updatedAt: now,
                      }
                    : f,
                );
                const next: FilesState = { version: state.version + 1, items: nextItems };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk(publicMetadata(nextItems[idx]!) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'files.rename',
                    args: { fileId: prev.id, name: prev.name },
                    expectedRevision: nextRev,
                    summary: `Rename back to "${prev.name}"`,
                  },
                  events: [
                    {
                      type: 'files.item_renamed',
                      occurredAt: now,
                      payload: { fileId: prev.id, fromName: prev.name, toName: nextName },
                    },
                  ],
                });
              }

              if (cmd.id === 'files.move') {
                const idx = state.items.findIndex((f) => f.id === args.fileId);
                if (idx === -1) return commandFail('not_found', `File "${String(args.fileId)}" not found`);
                const prev = state.items[idx]!;
                const nextFolderId =
                  typeof args.folderId === 'string' && args.folderId.length > 0 ? args.folderId : null;
                const nextItems = state.items.map((f, i) =>
                  i === idx ? { ...f, folderId: nextFolderId, updatedAt: now } : f,
                );
                const next: FilesState = { version: state.version + 1, items: nextItems };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.version}`;
                return commandOk(publicMetadata(nextItems[idx]!) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'files.move',
                    args: { fileId: prev.id, folderId: prev.folderId ?? '' },
                    expectedRevision: nextRev,
                    summary: `Move back to folder "${prev.folderId ?? 'root'}"`,
                  },
                  events: [
                    {
                      type: 'files.item_updated',
                      occurredAt: now,
                      payload: { fileId: prev.id, folderId: nextFolderId },
                    },
                  ],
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
