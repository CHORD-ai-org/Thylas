/// <reference types="node" />
/**
 * `core.note` — Native stateful Markdown note Component with provenance fields
 * and versioned rollback (Line 1 · W2).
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

const STATE_KEY = 'note_state';
const PROPOSALS_KEY = 'note_proposals';

export type NoteProvenance = {
  threadId?: string;
  messageId?: string;
  snapshotId?: string;
  sourceRevision?: string;
};

type NoteContent = {
  title: string;
  body: string;
  archived: boolean;
  provenance?: NoteProvenance;
};

type NoteState = {
  version: number;
  current: NoteContent;
  history: Record<number, NoteContent>;
};

export type NoteProposal = {
  id: string;
  body: string;
  rationale?: string;
  status: 'open' | 'applied' | 'dismissed';
  createdAt: string;
};

export type NoteConfig = {
  workspaceId: string;
  title: string;
  initialBody?: string;
  provenance?: NoteProvenance;
};

export type NoteHooks = {
  checkHealth?: () => { state: 'active' | 'degraded' | 'unavailable'; reasonCode?: string; message?: string };
};

const COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'note.read',
    summary: 'Read the current note title, body, and provenance.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'note.create',
    summary: 'Initialize or replace note content with provenance.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['title', 'body'],
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 200 },
        body: { type: 'string' },
        provenance: { type: 'object' },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'note.update_section',
    summary: 'Update the note body (or title) and return a rollback handle.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['body'],
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 200 },
        body: { type: 'string' },
        provenance: { type: 'object' },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'note.propose_edit',
    summary: 'Stage a non-destructive edit proposal without modifying the live note.',
    mode: 'propose',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['body'],
      properties: {
        proposalId: { type: 'string', minLength: 1 },
        body: { type: 'string' },
        rationale: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'note.dismiss_proposal',
    summary: 'Dismiss a staged note edit proposal.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['proposalId'],
      properties: { proposalId: { type: 'string', minLength: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'note.reopen_proposal',
    summary: 'Reopen a previously dismissed note edit proposal.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['proposalId'],
      properties: { proposalId: { type: 'string', minLength: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'note.rollback',
    summary: 'Restore the note content to a prior version (forward revision).',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['targetVersion'],
      properties: { targetVersion: { type: 'integer', minimum: 1 } },
      additionalProperties: false,
    },
  },
  {
    id: 'note.archive',
    summary: 'Archive this note while keeping history intact.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'note.restore',
    summary: 'Restore a previously archived note.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const EVENTS: readonly EventDefinition[] = [
  {
    type: 'note.created',
    summary: 'Emitted when a note is created or replaced.',
    payloadSchema: { type: 'object', required: ['title', 'revision'] },
  },
  {
    type: 'note.updated',
    summary: 'Emitted when a note is updated or rolled back.',
    payloadSchema: { type: 'object', required: ['revision'] },
    coalesceKey: 'revision',
  },
  {
    type: 'note.proposal_created',
    summary: 'Emitted when a note edit proposal is staged.',
    payloadSchema: { type: 'object', required: ['proposalId'] },
    coalesceKey: 'proposalId',
  },
  {
    type: 'note.archived',
    summary: 'Emitted when a note is archived.',
    payloadSchema: { type: 'object' },
  },
];

const PROJECTION: ProjectionSpec = {
  rendererKind: 'markdown-note',
  slots: ['chip', 'card', 'panel', 'inspector'],
  slotConfigs: {
    card: { maxBytes: 2_048 },
    panel: { maxBytes: 32_768 },
  },
  interactiveCommands: ['note.update_section', 'note.propose_edit', 'note.rollback', 'note.archive'],
};

function cloneContent(c: NoteContent): NoteContent {
  return {
    title: c.title,
    body: c.body,
    archived: c.archived,
    ...(c.provenance ? { provenance: { ...c.provenance } } : {}),
  };
}

export function createNoteDefinition(hooks?: NoteHooks): ComponentDefinition<NoteConfig> {
  return {
    kind: 'core.note',
    version: '1.0.0',
    statefulness: 'stateful',
    origin: 'native',
    configSchema: {
      type: 'object',
      required: ['workspaceId', 'title'],
      properties: {
        workspaceId: { type: 'string', minLength: 1 },
        title: { type: 'string', minLength: 1, maxLength: 200 },
        initialBody: { type: 'string' },
        provenance: { type: 'object' },
      },
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';
      let propSeq = 0;

      async function loadState(): Promise<NoteState> {
        const stored = await deps.readScopedState<NoteState>(STATE_KEY);
        if (stored) return stored;
        const initContent: NoteContent = {
          title: config.title,
          body: config.initialBody ?? '',
          archived: false,
          ...(config.provenance ? { provenance: { ...config.provenance } } : {}),
        };
        const init: NoteState = {
          version: 1,
          current: initContent,
          history: { 1: cloneContent(initContent) },
        };
        await deps.writeScopedState(STATE_KEY, init);
        return init;
      }

      async function loadProposals(): Promise<NoteProposal[]> {
        return (await deps.readScopedState<NoteProposal[]>(PROPOSALS_KEY)) ?? [];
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
            message: ext.message ?? `Note component is ${ext.state}`,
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
            kind: 'core.note',
            version: '1.0.0',
            statefulness: 'stateful',
            origin: 'native',
            scope: meta.scope,
            projectable: true,
            health,
            summary: 'Versioned Markdown note with provenance for summaries and write-backs.',
            forWork: 'Drafting research notes, saving provenance-backed summaries, and proposing edits.',
            notFor: 'Large binary blobs or multi-file directory trees.',
            tags: ['note', 'markdown', 'provenance', 'core'],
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
        kind: 'core.note',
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

          const content = cloneContent(state.current);
          const totalEstimatedBytes = estimateUtf8Bytes(content);
          let truncated = false;
          if (options?.budget?.maxBytes !== undefined && totalEstimatedBytes > options.budget.maxBytes) {
            const keep = Math.max(0, options.budget.maxBytes - 80);
            content.body = content.body.slice(0, keep);
            truncated = true;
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

              if (cmd.id === 'note.read') {
                return commandOk(cloneContent(state.current) as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'note.create') {
                const prevVersion = state.version;
                const nextVersion = prevVersion + 1;
                const nextContent: NoteContent = {
                  title: String(args.title),
                  body: String(args.body),
                  archived: false,
                  ...(args.provenance ? { provenance: { ...(args.provenance as NoteProvenance) } } : {}),
                };
                const next: NoteState = {
                  version: nextVersion,
                  current: nextContent,
                  history: { ...state.history, [nextVersion]: cloneContent(nextContent) },
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${nextVersion}`;
                return commandOk(cloneContent(nextContent) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.archive',
                    args: {},
                    expectedRevision: nextRev,
                    summary: 'Archive newly created note',
                  },
                  events: [
                    {
                      type: 'note.created',
                      occurredAt: now,
                      payload: { title: nextContent.title, revision: nextRev },
                    },
                  ],
                });
              }

              if (cmd.id === 'note.update_section') {
                const prevVersion = state.version;
                const nextVersion = prevVersion + 1;
                const nextContent: NoteContent = {
                  title: typeof args.title === 'string' ? args.title : state.current.title,
                  body: String(args.body),
                  archived: state.current.archived,
                  ...(args.provenance
                    ? { provenance: { ...(args.provenance as NoteProvenance) } }
                    : state.current.provenance
                      ? { provenance: { ...state.current.provenance } }
                      : {}),
                };
                const next: NoteState = {
                  version: nextVersion,
                  current: nextContent,
                  history: { ...state.history, [nextVersion]: cloneContent(nextContent) },
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${nextVersion}`;
                return commandOk(cloneContent(nextContent) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: nextRev,
                    summary: `Revert note back to v${prevVersion}`,
                  },
                  events: [{ type: 'note.updated', occurredAt: now, payload: { revision: nextRev } }],
                });
              }

              if (cmd.id === 'note.propose_edit') {
                const proposals = await loadProposals();
                propSeq += 1;
                const proposalId =
                  typeof args.proposalId === 'string' ? args.proposalId : `nprop-${propSeq}-${Date.now()}`;
                const prop: NoteProposal = {
                  id: proposalId,
                  body: String(args.body),
                  ...(typeof args.rationale === 'string' ? { rationale: args.rationale } : {}),
                  status: 'open',
                  createdAt: now,
                };
                proposals.push(prop);
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                return commandOk(prop as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.dismiss_proposal',
                    args: { proposalId },
                    expectedRevision: `v${state.version}`,
                  },
                  events: [
                    { type: 'note.proposal_created', occurredAt: now, payload: { proposalId } },
                  ],
                });
              }

              if (cmd.id === 'note.dismiss_proposal') {
                const proposals = await loadProposals();
                const target = proposals.find((p) => p.id === args.proposalId);
                if (!target) return commandFail('not_found', `Proposal "${String(args.proposalId)}" not found`);
                target.status = 'dismissed';
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                return commandOk(target as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.reopen_proposal',
                    args: { proposalId: target.id },
                    expectedRevision: `v${state.version}`,
                  },
                });
              }

              if (cmd.id === 'note.reopen_proposal') {
                const proposals = await loadProposals();
                const target = proposals.find((p) => p.id === args.proposalId);
                if (!target) return commandFail('not_found', `Proposal "${String(args.proposalId)}" not found`);
                target.status = 'open';
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                return commandOk(target as T, {
                  revision: `v${state.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.dismiss_proposal',
                    args: { proposalId: target.id },
                    expectedRevision: `v${state.version}`,
                  },
                });
              }

              if (cmd.id === 'note.rollback') {
                const targetVersion = Number(args.targetVersion);
                const targetContent = state.history[targetVersion];
                if (!targetContent) {
                  return commandFail('not_found', `Note version v${targetVersion} not found`);
                }
                const prevVersion = state.version;
                const nextVersion = prevVersion + 1;
                const restored = cloneContent(targetContent);
                const next: NoteState = {
                  version: nextVersion,
                  current: restored,
                  history: { ...state.history, [nextVersion]: cloneContent(restored) },
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${nextVersion}`;
                return commandOk(cloneContent(restored) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'note.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: nextRev,
                  },
                  events: [{ type: 'note.updated', occurredAt: now, payload: { revision: nextRev } }],
                });
              }

              if (cmd.id === 'note.archive') {
                const nextVersion = state.version + 1;
                const nextContent = { ...cloneContent(state.current), archived: true };
                const next: NoteState = {
                  version: nextVersion,
                  current: nextContent,
                  history: { ...state.history, [nextVersion]: cloneContent(nextContent) },
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${nextVersion}`;
                return commandOk({ archived: true } as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: { commandId: 'note.restore', args: {}, expectedRevision: nextRev },
                  events: [{ type: 'note.archived', occurredAt: now, payload: {} }],
                });
              }

              if (cmd.id === 'note.restore') {
                const nextVersion = state.version + 1;
                const nextContent = { ...cloneContent(state.current), archived: false };
                const next: NoteState = {
                  version: nextVersion,
                  current: nextContent,
                  history: { ...state.history, [nextVersion]: cloneContent(nextContent) },
                };
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${nextVersion}`;
                return commandOk({ archived: false } as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: { commandId: 'note.archive', args: {}, expectedRevision: nextRev },
                  events: [{ type: 'note.updated', occurredAt: now, payload: { revision: nextRev } }],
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
