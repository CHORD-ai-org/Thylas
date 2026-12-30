/**
 * Unified canonical contract for Thylas Components (Line 1 · Unit 1 · v1.0).
 * Pure shared contract: zero DOM, zero React, zero storage/network coupling.
 */
import { canonicalJson, hashOf, sha256Hex } from './hash.ts';

export type ComponentStatefulness = 'stateful' | 'reference-backed' | 'stateless';
export type ComponentOrigin = 'native' | 'external-connector' | 'mcp-bridged' | 'custom';
export type ComponentHealthState = 'active' | 'degraded' | 'unavailable' | 'paused' | 'disposed';
export type RevisionStrength = 'strong' | 'weak';

export type ComponentScope =
  | { kind: 'global' }
  | { kind: 'workspace'; workspaceId: string }
  | { kind: 'project'; workspaceId: string; projectId: string }
  | { kind: 'thread'; workspaceId: string; threadId: string }
  | { kind: 'coworker-private'; coworkerId: string };

/** Objective physical side-effect facts — NEVER encodes approval policy. */
export type EffectProfile = {
  mutation: 'none' | 'local' | 'shared' | 'external';
  reversibility: 'reversible' | 'compensatable' | 'irreversible';
  idempotency: 'inherent' | 'keyed' | 'non_idempotent';
  cost: 'free' | 'low' | 'medium' | 'high';
};

export type CommandMode = 'read' | 'propose' | 'mutate';

export type ComponentErrorKind =
  | 'invalid_input'
  | 'precondition_failed'
  | 'not_found'
  | 'conflict'
  | 'degraded'
  | 'rate_limited'
  | 'timeout'
  | 'aborted'
  | 'upstream_error'
  | 'internal_error';

export const DEFAULT_ERROR_RETRYABLE: Record<ComponentErrorKind, boolean> = {
  invalid_input: false,
  precondition_failed: false,
  not_found: false,
  conflict: true,
  degraded: false,
  rate_limited: true,
  timeout: true,
  aborted: false,
  upstream_error: true,
  internal_error: false,
};

export type CommandExample = {
  label: string;
  args: Record<string, unknown>;
};

export type CommandSummary = {
  id: string;
  summary: string;
  mode: CommandMode;
  effect: EffectProfile;
};

export type CommandDefinition = CommandSummary & {
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  preconditions?: string[];
  errorCodes?: ComponentErrorKind[];
  examples?: CommandExample[];
};

export type EventSummary = {
  type: string;
  summary: string;
};

export type EventDefinition = EventSummary & {
  payloadSchema: Record<string, unknown>;
  /** Optional payload field Bus can use to coalesce rapid bursts. */
  coalesceKey?: string;
};

export type ProjectionSlot = 'chip' | 'card' | 'panel' | 'inspector';

export type ProjectionSlotConfig = {
  selector?: Record<string, unknown>;
  maxBytes?: number;
  maxItems?: number;
};

export type ProjectionSummary = {
  rendererKind: string;
  slots: ProjectionSlot[];
};

export type ProjectionSpec = ProjectionSummary & {
  slotConfigs?: Partial<Record<ProjectionSlot, ProjectionSlotConfig>>;
  /** Command IDs that UI controls inside this projection are allowed to dispatch. */
  interactiveCommands?: string[];
};

/** L0 · Card (~50–70 tokens) */
export type ComponentCard = {
  id: string;
  kind: string;
  version: string;
  statefulness: ComponentStatefulness;
  origin: ComponentOrigin;
  scope: ComponentScope;
  projectable: boolean;
  projectionSummary?: ProjectionSummary;
  health: ComponentHealthState;
  summary: string;
  forWork: string;
  notFor: string;
  tags: string[];
  commandCount: number;
  eventCount: number;
};

/** L1 · Index (~180–350 tokens) */
export type ComponentIndex = ComponentCard & {
  commands: CommandSummary[];
  emits: EventSummary[];
  projection?: ProjectionSpec;
};

/** L2 · Contract (on-demand detailed schemas) */
export type ComponentContract = ComponentCard & {
  commands: CommandDefinition[];
  emits: EventDefinition[];
  projection?: ProjectionSpec;
};

export type ComponentHealthReport = {
  state: ComponentHealthState;
  checkedAt: string;
  reasonCode?: string;
  message?: string;
};

export type SnapshotBudget = {
  maxBytes?: number;
  maxItems?: number;
  cursor?: string;
};

export type SnapshotOptions = {
  selector?: Record<string, unknown>;
  budget?: SnapshotBudget;
  /** O(1) freshness probe (used by Line 2 Reference-Anchored Memory & UI refresh). */
  ifNoneMatch?: string;
};

export type ComponentSnapshot<T = unknown> =
  | {
      notModified: true;
      componentId: string;
      revision: string;
      revisionStrength: RevisionStrength;
      checkedAt: string;
    }
  | {
      notModified: false;
      componentId: string;
      revision: string;
      revisionStrength: RevisionStrength;
      /** SHA-256 hex digest of normalized snapshot payload for byte-exact provenance. */
      contentHash: string;
      capturedAt: string;
      staleAfterMs?: number;
      truncated: boolean;
      totalEstimatedBytes?: number;
      nextCursor?: string;
      selector?: Record<string, unknown>;
      data: T;
    };

export type InverseHandle = {
  commandId: string;
  args: Record<string, unknown>;
  /** Mandatory optimistic guard so undo NEVER silently overwrites newer revisions. */
  expectedRevision: string;
  summary?: string;
};

export type ComponentDomainEvent = {
  type: string;
  occurredAt: string;
  payload: unknown;
};

export type CommandExecutionContext = {
  idempotencyKey: string;
  expectedRevision?: string;
  traceId: string;
  issuedAt: string;
  /** Bounded-sync execution ceiling in milliseconds (Phase 1 default: 15_000). */
  timeoutMs: number;
  signal?: AbortSignal;
};

export type ComponentError = {
  kind: ComponentErrorKind;
  message: string;
  retryable: boolean;
  reasonCode?: string;
  retryAfterMs?: number;
  currentRevision?: string;
  details?: unknown;
};

export type CommandResult<T = unknown> =
  | {
      ok: true;
      revision?: string;
      revisionStrength?: RevisionStrength;
      data: T;
      inverse?: InverseHandle;
      events?: ComponentDomainEvent[];
    }
  | {
      ok: false;
      error: ComponentError;
    };

export type ComponentLifecycleAction = 'init' | 'pause' | 'resume' | 'archive' | 'dispose';

export type InspectFilter = {
  commandIds?: string[];
  eventTypes?: string[];
};

/** Uniform runtime interface every Thylas ComponentInstance implements. */
export interface ComponentInstance {
  readonly id: string;
  readonly kind: string;
  readonly version: string;
  inspect(depth: 'L0'): ComponentCard;
  inspect(depth: 'L1'): ComponentIndex;
  inspect(depth: 'L2', filter?: InspectFilter): ComponentContract;
  health(): Promise<ComponentHealthReport>;
  snapshot<T = unknown>(options?: SnapshotOptions): Promise<ComponentSnapshot<T>>;
  execute<T = unknown>(
    commandId: string,
    args: Record<string, unknown>,
    ctx: CommandExecutionContext,
  ): Promise<CommandResult<T>>;
  lifecycle(action: ComponentLifecycleAction): Promise<void>;
}

/** Host-provided isolated dependencies injected at instantiation time. */
export interface ComponentRuntimeDeps {
  readonly instanceId: string;
  readonly scope: ComponentScope;
  nowIso(): string;
  sha256(input: string): string;
  readScopedState<T = unknown>(key: string): Promise<T | null>;
  writeScopedState<T = unknown>(key: string, value: T): Promise<void>;
  /** Persisted keyed-idempotency lookup scoped to (instanceId, commandId, key). */
  getIdempotentReceipt(
    commandId: string,
    key: string,
  ): Promise<{ argsHash: string; result: CommandResult } | null>;
  saveIdempotentReceipt(
    commandId: string,
    key: string,
    argsHash: string,
    result: CommandResult,
  ): Promise<void>;
  emitHealthTransition?(report: ComponentHealthReport): void;
}

/** Static blueprint registered into the Host ComponentRegistry. */
export interface ComponentDefinition<TConfig = Record<string, unknown>> {
  readonly kind: string;
  readonly version: string;
  readonly statefulness: ComponentStatefulness;
  readonly origin: ComponentOrigin;
  readonly configSchema: Record<string, unknown>;
  create(
    meta: { id: string; scope: ComponentScope },
    config: TConfig,
    deps: ComponentRuntimeDeps,
  ): ComponentInstance;
  migrate?(fromVersion: string, rawState: unknown): Promise<unknown>;
}

/* -------------------------------------------------------------------------- */
/* Pure shared helper functions                                               */
/* -------------------------------------------------------------------------- */

export function scopeKey(scope: ComponentScope): string {
  switch (scope.kind) {
    case 'global':
      return 'global';
    case 'workspace':
      return `ws:${scope.workspaceId}`;
    case 'project':
      return `proj:${scope.workspaceId}:${scope.projectId}`;
    case 'thread':
      return `thread:${scope.workspaceId}:${scope.threadId}`;
    case 'coworker-private':
      return `cw:${scope.coworkerId}`;
  }
}

export function isSameScope(a: ComponentScope, b: ComponentScope): boolean {
  return scopeKey(a) === scopeKey(b);
}

export function commandOk<T>(
  data: T,
  opts?: {
    revision?: string;
    revisionStrength?: RevisionStrength;
    inverse?: InverseHandle;
    events?: ComponentDomainEvent[];
  },
): Extract<CommandResult<T>, { ok: true }> {
  return {
    ok: true,
    data,
    ...(opts?.revision !== undefined ? { revision: opts.revision } : {}),
    ...(opts?.revisionStrength !== undefined ? { revisionStrength: opts.revisionStrength } : {}),
    ...(opts?.inverse !== undefined ? { inverse: opts.inverse } : {}),
    ...(opts?.events !== undefined ? { events: opts.events } : {}),
  };
}

export function commandFail(
  kind: ComponentErrorKind,
  message: string,
  opts?: {
    retryable?: boolean;
    reasonCode?: string;
    retryAfterMs?: number;
    currentRevision?: string;
    details?: unknown;
  },
): Extract<CommandResult<never>, { ok: false }> {
  return {
    ok: false,
    error: {
      kind,
      message,
      retryable: opts?.retryable ?? DEFAULT_ERROR_RETRYABLE[kind],
      ...(opts?.reasonCode !== undefined ? { reasonCode: opts.reasonCode } : {}),
      ...(opts?.retryAfterMs !== undefined ? { retryAfterMs: opts.retryAfterMs } : {}),
      ...(opts?.currentRevision !== undefined ? { currentRevision: opts.currentRevision } : {}),
      ...(opts?.details !== undefined ? { details: opts.details } : {}),
    },
  };
}

const UTF8_ENCODER = new TextEncoder();

export function estimateUtf8Bytes(value: unknown): number {
  const serialized = typeof value === 'string' ? value : canonicalJson(value);
  return UTF8_ENCODER.encode(serialized).length;
}

export function computeContentHash(data: unknown): string {
  return hashOf(data);
}

export function computeArgsHash(args: Record<string, unknown>): string {
  return sha256Hex(canonicalJson(args));
}

export function buildNotModifiedSnapshot(params: {
  componentId: string;
  revision: string;
  revisionStrength: RevisionStrength;
  checkedAt: string;
}): Extract<ComponentSnapshot<never>, { notModified: true }> {
  return {
    notModified: true,
    componentId: params.componentId,
    revision: params.revision,
    revisionStrength: params.revisionStrength,
    checkedAt: params.checkedAt,
  };
}

export function buildSnapshot<T>(params: {
  componentId: string;
  revision: string;
  revisionStrength: RevisionStrength;
  capturedAt: string;
  data: T;
  truncated?: boolean;
  totalEstimatedBytes?: number;
  nextCursor?: string;
  staleAfterMs?: number;
  selector?: Record<string, unknown>;
}): Extract<ComponentSnapshot<T>, { notModified: false }> {
  return {
    notModified: false,
    componentId: params.componentId,
    revision: params.revision,
    revisionStrength: params.revisionStrength,
    contentHash: computeContentHash(params.data),
    capturedAt: params.capturedAt,
    truncated: params.truncated ?? false,
    ...(params.staleAfterMs !== undefined ? { staleAfterMs: params.staleAfterMs } : {}),
    ...(params.totalEstimatedBytes !== undefined
      ? { totalEstimatedBytes: params.totalEstimatedBytes }
      : {}),
    ...(params.nextCursor !== undefined ? { nextCursor: params.nextCursor } : {}),
    ...(params.selector !== undefined ? { selector: params.selector } : {}),
    data: params.data,
  };
}

/** Projects a clean L0 ComponentCard without leaking L1/L2 fields. */
export function buildComponentCard(input: ComponentCard): ComponentCard {
  return {
    id: input.id,
    kind: input.kind,
    version: input.version,
    statefulness: input.statefulness,
    origin: input.origin,
    scope: input.scope,
    projectable: input.projectable,
    ...(input.projectionSummary
      ? {
          projectionSummary: {
            rendererKind: input.projectionSummary.rendererKind,
            slots: [...input.projectionSummary.slots],
          },
        }
      : {}),
    health: input.health,
    summary: input.summary,
    forWork: input.forWork,
    notFor: input.notFor,
    tags: [...input.tags],
    commandCount: input.commandCount,
    eventCount: input.eventCount,
  };
}

export function inspectComponent(params: {
  card: Omit<ComponentCard, 'commandCount' | 'eventCount' | 'projectionSummary'>;
  commands: readonly CommandDefinition[];
  emits: readonly EventDefinition[];
  projection?: ProjectionSpec;
  depth: 'L0';
  filter?: InspectFilter;
}): ComponentCard;
export function inspectComponent(params: {
  card: Omit<ComponentCard, 'commandCount' | 'eventCount' | 'projectionSummary'>;
  commands: readonly CommandDefinition[];
  emits: readonly EventDefinition[];
  projection?: ProjectionSpec;
  depth: 'L1';
  filter?: InspectFilter;
}): ComponentIndex;
export function inspectComponent(params: {
  card: Omit<ComponentCard, 'commandCount' | 'eventCount' | 'projectionSummary'>;
  commands: readonly CommandDefinition[];
  emits: readonly EventDefinition[];
  projection?: ProjectionSpec;
  depth: 'L2';
  filter?: InspectFilter;
}): ComponentContract;
export function inspectComponent(params: {
  card: Omit<ComponentCard, 'commandCount' | 'eventCount' | 'projectionSummary'>;
  commands: readonly CommandDefinition[];
  emits: readonly EventDefinition[];
  projection?: ProjectionSpec;
  depth: 'L0' | 'L1' | 'L2';
  filter?: InspectFilter;
}): ComponentCard | ComponentIndex | ComponentContract;
/** Projects progressive L0 / L1 / L2 disclosure from one canonical definition set. */
export function inspectComponent(params: {
  card: Omit<ComponentCard, 'commandCount' | 'eventCount' | 'projectionSummary'>;
  commands: readonly CommandDefinition[];
  emits: readonly EventDefinition[];
  projection?: ProjectionSpec;
  depth: 'L0' | 'L1' | 'L2';
  filter?: InspectFilter;
}): ComponentCard | ComponentIndex | ComponentContract {
  const baseCard = buildComponentCard({
    ...params.card,
    ...(params.projection
      ? {
          projectionSummary: {
            rendererKind: params.projection.rendererKind,
            slots: [...params.projection.slots],
          },
        }
      : {}),
    commandCount: params.commands.length,
    eventCount: params.emits.length,
  });

  if (params.depth === 'L0') {
    return baseCard;
  }

  if (params.depth === 'L1') {
    return {
      ...baseCard,
      commands: params.commands.map((cmd) => ({
        id: cmd.id,
        summary: cmd.summary,
        mode: cmd.mode,
        effect: { ...cmd.effect },
      })),
      emits: params.emits.map((evt) => ({
        type: evt.type,
        summary: evt.summary,
      })),
      ...(params.projection ? { projection: structuredClone(params.projection) } : {}),
    };
  }

  const cmdSet = params.filter?.commandIds ? new Set(params.filter.commandIds) : null;
  const evtSet = params.filter?.eventTypes ? new Set(params.filter.eventTypes) : null;

  return {
    ...baseCard,
    commands: params.commands
      .filter((cmd) => (cmdSet ? cmdSet.has(cmd.id) : true))
      .map((cmd) => structuredClone(cmd)),
    emits: params.emits
      .filter((evt) => (evtSet ? evtSet.has(evt.type) : true))
      .map((evt) => structuredClone(evt)),
    ...(params.projection ? { projection: structuredClone(params.projection) } : {}),
  };
}

export type SchemaValidationIssue = {
  path: string;
  message: string;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateNode(
  schema: Record<string, unknown>,
  value: unknown,
  path: string,
  issues: SchemaValidationIssue[],
): void {
  const enumValues = schema.enum;
  if (Array.isArray(enumValues) && !enumValues.includes(value)) {
    issues.push({ path, message: `must be one of ${enumValues.map(String).join(', ')}` });
    return;
  }

  const expectedType = schema.type;
  if (typeof expectedType === 'string') {
    switch (expectedType) {
      case 'string': {
        if (typeof value !== 'string') {
          issues.push({ path, message: 'must be a string' });
          return;
        }
        if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
          issues.push({ path, message: `length must be >= ${schema.minLength}` });
        }
        if (typeof schema.maxLength === 'number' && value.length > schema.maxLength) {
          issues.push({ path, message: `length must be <= ${schema.maxLength}` });
        }
        break;
      }
      case 'number': {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          issues.push({ path, message: 'must be a finite number' });
          return;
        }
        if (typeof schema.minimum === 'number' && value < schema.minimum) {
          issues.push({ path, message: `must be >= ${schema.minimum}` });
        }
        if (typeof schema.maximum === 'number' && value > schema.maximum) {
          issues.push({ path, message: `must be <= ${schema.maximum}` });
        }
        break;
      }
      case 'integer': {
        if (typeof value !== 'number' || !Number.isInteger(value)) {
          issues.push({ path, message: 'must be an integer' });
          return;
        }
        if (typeof schema.minimum === 'number' && value < schema.minimum) {
          issues.push({ path, message: `must be >= ${schema.minimum}` });
        }
        if (typeof schema.maximum === 'number' && value > schema.maximum) {
          issues.push({ path, message: `must be <= ${schema.maximum}` });
        }
        break;
      }
      case 'boolean': {
        if (typeof value !== 'boolean') {
          issues.push({ path, message: 'must be a boolean' });
          return;
        }
        break;
      }
      case 'array': {
        if (!Array.isArray(value)) {
          issues.push({ path, message: 'must be an array' });
          return;
        }
        if (isPlainObject(schema.items)) {
          for (let i = 0; i < value.length; i += 1) {
            validateNode(schema.items, value[i], `${path}[${i}]`, issues);
          }
        }
        break;
      }
      case 'object': {
        if (!isPlainObject(value)) {
          issues.push({ path, message: 'must be an object' });
          return;
        }
        const required = Array.isArray(schema.required) ? schema.required : [];
        for (const reqKey of required) {
          if (typeof reqKey === 'string' && !(reqKey in value)) {
            issues.push({ path: path ? `${path}.${reqKey}` : reqKey, message: 'is required' });
          }
        }
        const properties = isPlainObject(schema.properties) ? schema.properties : null;
        if (properties) {
          for (const [k, propSchema] of Object.entries(properties)) {
            if (k in value && value[k] !== undefined && isPlainObject(propSchema)) {
              validateNode(propSchema, value[k], path ? `${path}.${k}` : k, issues);
            }
          }
          if (schema.additionalProperties === false) {
            for (const k of Object.keys(value)) {
              if (!(k in properties)) {
                issues.push({
                  path: path ? `${path}.${k}` : k,
                  message: 'is not an allowed property',
                });
              }
            }
          }
        }
        break;
      }
      default:
        break;
    }
  }
}

/**
 * Lightweight, zero-dependency JSON Schema validator for Component contracts.
 * Supports `type`, `required`, `properties`, `additionalProperties: false`,
 * `enum`, `items`, `minLength`, `maxLength`, `minimum`, and `maximum`.
 */
export function validateArgsAgainstSchema(
  schema: Record<string, unknown>,
  args: unknown,
): SchemaValidationIssue[] {
  const issues: SchemaValidationIssue[] = [];
  if (Object.keys(schema).length === 0) return issues;
  validateNode(schema, args, '', issues);
  return issues;
}

/** Recursively scans a payload for any secret canary substring (for leak audits). */
export function findLeakedSecrets(value: unknown, secrets: readonly string[]): string[] {
  const hits = new Set<string>();
  const nonEmpty = secrets.filter((s) => s.length > 0);
  if (nonEmpty.length === 0) return [];

  const visited = new WeakSet<object>();

  function walk(node: unknown): void {
    if (typeof node === 'string') {
      for (const secret of nonEmpty) {
        if (node.includes(secret)) hits.add(secret);
      }
      return;
    }
    if (node === null || typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      walk(k);
      walk(v);
    }
  }

  walk(value);
  return [...hits];
}
