/// <reference types="node" />
/**
 * `core.purpose-doc` — Native stateful Component wrapping `src/lib/space-overview.ts`.
 *
 * Holds a project/workspace's shared Purpose / Current Focus / Open Work / Next Focus
 * with monotonic `strong` revisions, patch proposals, and reversible rollbacks.
 * `snapshot.data` contains pure domain fields so rollback restores byte-exact `contentHash`.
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
import {
  applySpaceUpdate,
  emptySpaceOverview,
  restoreSpaceRevision,
  type SpacePatch,
  type SpaceProvenance,
  type SpaceRecord,
  type SpaceWorkItem,
} from '../../../src/lib/space-overview.ts';
import { runCommandPipeline } from '../registry.ts';

const STATE_KEY = 'purpose_record';
const PROPOSALS_KEY = 'purpose_proposals';

export type PurposeProposal = {
  id: string;
  patch: SpacePatch;
  rationale?: string;
  createdAt: string;
  status: 'open' | 'applied' | 'dismissed';
};

export type PurposeDocConfig = {
  workspaceId: string;
  projectId?: string | null;
  initialPurpose?: string;
  initialCurrentFocus?: string;
  initialOpenWork?: SpaceWorkItem[];
  initialNextFocus?: string;
};

export type PurposeDocHooks = {
  checkHealth?: () => { state: 'active' | 'degraded' | 'unavailable'; reasonCode?: string; message?: string };
};

const COMMANDS: readonly CommandDefinition[] = [
  {
    id: 'purpose.read',
    summary: 'Read the current Purpose Space overview fields.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'purpose.list_revisions',
    summary: 'List historical revisions retained for this Purpose document.',
    mode: 'read',
    effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    id: 'purpose.propose_patch',
    summary: 'Create a non-destructive patch proposal for the Purpose overview.',
    mode: 'propose',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['patch'],
      properties: {
        proposalId: { type: 'string', minLength: 1, maxLength: 120 },
        rationale: { type: 'string', maxLength: 1000 },
        patch: {
          type: 'object',
          properties: {
            purpose: { type: 'string' },
            currentFocus: { type: 'string' },
            nextFocus: { type: 'string' },
            openWork: { type: 'array' },
          },
        },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'purpose.dismiss_proposal',
    summary: 'Dismiss an open Purpose patch proposal.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['proposalId'],
      properties: { proposalId: { type: 'string', minLength: 1, maxLength: 120 } },
      additionalProperties: false,
    },
  },
  {
    id: 'purpose.reopen_proposal',
    summary: 'Reopen a previously dismissed Purpose patch proposal.',
    mode: 'mutate',
    effect: { mutation: 'local', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['proposalId'],
      properties: { proposalId: { type: 'string', minLength: 1, maxLength: 120 } },
      additionalProperties: false,
    },
  },
  {
    id: 'purpose.apply_patch',
    summary: 'Apply a patch to the Purpose overview and return a rollback handle.',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      properties: {
        proposalId: { type: 'string', minLength: 1, maxLength: 120 },
        patch: {
          type: 'object',
          properties: {
            purpose: { type: 'string' },
            currentFocus: { type: 'string' },
            nextFocus: { type: 'string' },
            openWork: { type: 'array' },
          },
        },
        provenance: { type: 'object' },
      },
      additionalProperties: false,
    },
  },
  {
    id: 'purpose.rollback',
    summary: 'Restore the Purpose overview content to a prior version (forward revision).',
    mode: 'mutate',
    effect: { mutation: 'shared', reversibility: 'reversible', idempotency: 'keyed', cost: 'free' },
    inputSchema: {
      type: 'object',
      required: ['targetVersion'],
      properties: { targetVersion: { type: 'integer', minimum: 1 } },
      additionalProperties: false,
    },
  },
];

const EVENTS: readonly EventDefinition[] = [
  {
    type: 'purpose.proposal_created',
    summary: 'Emitted when a patch proposal is queued for this Purpose document.',
    payloadSchema: { type: 'object', required: ['proposalId'] },
    coalesceKey: 'proposalId',
  },
  {
    type: 'purpose.patch_applied',
    summary: 'Emitted when the Purpose overview is updated to a new revision.',
    payloadSchema: { type: 'object', required: ['revision', 'version'] },
    coalesceKey: 'version',
  },
  {
    type: 'purpose.rolled_back',
    summary: 'Emitted when the Purpose overview is rolled back to a prior version.',
    payloadSchema: { type: 'object', required: ['revision', 'targetVersion'] },
    coalesceKey: 'revision',
  },
];

const PROJECTION: ProjectionSpec = {
  rendererKind: 'purpose-overview',
  slots: ['chip', 'card', 'panel', 'inspector'],
  slotConfigs: {
    card: { maxBytes: 4_096 },
    panel: { maxBytes: 16_384 },
  },
  interactiveCommands: ['purpose.propose_patch', 'purpose.apply_patch', 'purpose.rollback'],
};

function extractDomainFields(record: SpaceRecord): {
  purpose: string;
  currentFocus: string;
  openWork: SpaceWorkItem[];
  nextFocus: string;
} {
  return {
    purpose: record.current.purpose,
    currentFocus: record.current.currentFocus,
    openWork: record.current.openWork.map((item) => ({ ...item })),
    nextFocus: record.current.nextFocus,
  };
}

export function createPurposeDocDefinition(hooks?: PurposeDocHooks): ComponentDefinition<PurposeDocConfig> {
  return {
    kind: 'core.purpose-doc',
    version: '1.0.0',
    statefulness: 'stateful',
    origin: 'native',
    configSchema: {
      type: 'object',
      required: ['workspaceId'],
      properties: {
        workspaceId: { type: 'string', minLength: 1 },
        projectId: { type: 'string' },
        initialPurpose: { type: 'string' },
        initialCurrentFocus: { type: 'string' },
        initialOpenWork: { type: 'array' },
        initialNextFocus: { type: 'string' },
      },
    },
    create(meta, config, deps): ComponentInstance {
      let lifecycleState: ComponentHealthState = 'paused';
      let proposalSeq = 0;

      async function loadRecord(): Promise<SpaceRecord> {
        const stored = await deps.readScopedState<SpaceRecord>(STATE_KEY);
        if (stored) return stored;
        const base: SpaceRecord = {
          current: emptySpaceOverview(config.workspaceId, config.projectId ?? null),
          revisions: [],
        };
        const initialized = applySpaceUpdate(
          base,
          {
            purpose: config.initialPurpose ?? '',
            currentFocus: config.initialCurrentFocus ?? '',
            openWork: (config.initialOpenWork ?? []).map((item) => ({ ...item })),
            nextFocus: config.initialNextFocus ?? '',
          },
          undefined,
          deps.nowIso(),
        );
        await deps.writeScopedState(STATE_KEY, initialized);
        return initialized;
      }

      async function loadProposals(): Promise<PurposeProposal[]> {
        return (await deps.readScopedState<PurposeProposal[]>(PROPOSALS_KEY)) ?? [];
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
            message: ext.message ?? `Purpose document is ${ext.state}`,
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
            kind: 'core.purpose-doc',
            version: '1.0.0',
            statefulness: 'stateful',
            origin: 'native',
            scope: meta.scope,
            projectable: true,
            health,
            summary: 'Hold and version a project or workspace shared Purpose overview.',
            forWork: 'Maintaining Purpose, Current Focus, Open Work, and Next Focus with rollback.',
            notFor: 'Storing full chat transcripts or raw binary files.',
            tags: ['purpose', 'overview', 'space', 'core'],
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
        kind: 'core.purpose-doc',
        version: '1.0.0',
        inspect,
        health: getHealth,

        async snapshot<T = unknown>(options?: SnapshotOptions) {
          const record = await loadRecord();
          const revision = `v${record.current.version}`;
          if (options?.ifNoneMatch === revision) {
            return buildNotModifiedSnapshot({
              componentId: meta.id,
              revision,
              revisionStrength: 'strong',
              checkedAt: deps.nowIso(),
            });
          }

          const fields = extractDomainFields(record);
          const totalEstimatedBytes = estimateUtf8Bytes(fields);
          let truncated = false;

          if (options?.budget?.maxItems !== undefined && fields.openWork.length > options.budget.maxItems) {
            fields.openWork = fields.openWork.slice(0, options.budget.maxItems);
            truncated = true;
          }
          if (options?.budget?.maxBytes !== undefined && estimateUtf8Bytes(fields) > options.budget.maxBytes) {
            while (fields.openWork.length > 0 && estimateUtf8Bytes(fields) > options.budget.maxBytes) {
              fields.openWork.pop();
              truncated = true;
            }
            if (estimateUtf8Bytes(fields) > options.budget.maxBytes) {
              truncated = true;
            }
          }

          return buildSnapshot({
            componentId: meta.id,
            revision,
            revisionStrength: 'strong',
            capturedAt: deps.nowIso(),
            data: fields as T,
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
            getRevision: async () => `v${(await loadRecord()).current.version}`,
            handler: async (cmd) => {
              const now = deps.nowIso();

              if (cmd.id === 'purpose.read') {
                const record = await loadRecord();
                return commandOk(extractDomainFields(record) as T, {
                  revision: `v${record.current.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'purpose.list_revisions') {
                const record = await loadRecord();
                return commandOk(record.revisions.map((r) => ({ ...r })) as T, {
                  revision: `v${record.current.version}`,
                  revisionStrength: 'strong',
                });
              }

              if (cmd.id === 'purpose.propose_patch') {
                const proposals = await loadProposals();
                proposalSeq += 1;
                const proposalId =
                  typeof args.proposalId === 'string' ? args.proposalId : `prop-${proposalSeq}-${Date.now()}`;
                const proposal: PurposeProposal = {
                  id: proposalId,
                  patch: structuredClone(args.patch as SpacePatch),
                  ...(typeof args.rationale === 'string' ? { rationale: args.rationale } : {}),
                  createdAt: now,
                  status: 'open',
                };
                proposals.push(proposal);
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                const record = await loadRecord();
                return commandOk(proposal as T, {
                  revision: `v${record.current.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'purpose.dismiss_proposal',
                    args: { proposalId },
                    expectedRevision: `v${record.current.version}`,
                    summary: `Dismiss proposal ${proposalId}`,
                  },
                  events: [
                    {
                      type: 'purpose.proposal_created',
                      occurredAt: now,
                      payload: { proposalId },
                    },
                  ],
                });
              }

              if (cmd.id === 'purpose.dismiss_proposal') {
                const proposals = await loadProposals();
                const target = proposals.find((p) => p.id === args.proposalId);
                if (!target) return commandFail('not_found', `Proposal "${String(args.proposalId)}" not found`);
                target.status = 'dismissed';
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                const record = await loadRecord();
                return commandOk(target as T, {
                  revision: `v${record.current.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'purpose.reopen_proposal',
                    args: { proposalId: target.id },
                    expectedRevision: `v${record.current.version}`,
                  },
                });
              }

              if (cmd.id === 'purpose.reopen_proposal') {
                const proposals = await loadProposals();
                const target = proposals.find((p) => p.id === args.proposalId);
                if (!target) return commandFail('not_found', `Proposal "${String(args.proposalId)}" not found`);
                target.status = 'open';
                await deps.writeScopedState(PROPOSALS_KEY, proposals);
                const record = await loadRecord();
                return commandOk(target as T, {
                  revision: `v${record.current.version}`,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'purpose.dismiss_proposal',
                    args: { proposalId: target.id },
                    expectedRevision: `v${record.current.version}`,
                  },
                });
              }

              if (cmd.id === 'purpose.apply_patch') {
                const record = await loadRecord();
                let patch = args.patch as SpacePatch | undefined;
                if (typeof args.proposalId === 'string') {
                  const proposals = await loadProposals();
                  const prop = proposals.find((p) => p.id === args.proposalId);
                  if (!prop) return commandFail('not_found', `Proposal "${args.proposalId}" not found`);
                  if (prop.status !== 'open') {
                    return commandFail('precondition_failed', `Proposal "${args.proposalId}" is ${prop.status}`, {
                      reasonCode: 'proposal_not_open',
                    });
                  }
                  patch = prop.patch;
                  prop.status = 'applied';
                  await deps.writeScopedState(PROPOSALS_KEY, proposals);
                }
                if (!patch) {
                  return commandFail('invalid_input', 'Either patch or proposalId is required');
                }
                const prevVersion = record.current.version;
                const next = applySpaceUpdate(
                  record,
                  patch,
                  args.provenance as SpaceProvenance | undefined,
                  now,
                );
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.current.version}`;
                return commandOk(extractDomainFields(next) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'purpose.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: nextRev,
                    summary: `Revert Purpose overview back to v${prevVersion}`,
                  },
                  events: [
                    {
                      type: 'purpose.patch_applied',
                      occurredAt: now,
                      payload: { revision: nextRev, version: next.current.version },
                    },
                  ],
                });
              }

              if (cmd.id === 'purpose.rollback') {
                const record = await loadRecord();
                const targetVersion = Number(args.targetVersion);
                const prevVersion = record.current.version;
                const exists = record.revisions.some((r) => r.version === targetVersion);
                if (!exists) {
                  return commandFail('not_found', `Purpose revision v${targetVersion} not found`);
                }
                const next = restoreSpaceRevision(record, targetVersion, now);
                await deps.writeScopedState(STATE_KEY, next);
                const nextRev = `v${next.current.version}`;
                return commandOk(extractDomainFields(next) as T, {
                  revision: nextRev,
                  revisionStrength: 'strong',
                  inverse: {
                    commandId: 'purpose.rollback',
                    args: { targetVersion: prevVersion },
                    expectedRevision: nextRev,
                    summary: `Undo rollback and return to v${prevVersion}`,
                  },
                  events: [
                    {
                      type: 'purpose.rolled_back',
                      occurredAt: now,
                      payload: { revision: nextRev, targetVersion },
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
            await loadRecord();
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
