/**
 * Unified canonical contract for Thylas Bus (Line 1 · Unit 2 · v1.0).
 * Pure shared contract depending ONLY on `./component.ts`.
 */
import type {
  CommandMode,
  CommandResult,
  ComponentCard,
  ComponentContract,
  ComponentError,
  ComponentIndex,
  ComponentScope,
  ComponentSnapshot,
  EffectProfile,
  InverseHandle,
  SnapshotOptions,
} from './component.ts';

export type Actor =
  | { kind: 'human'; userId: string; role: 'owner' | 'editor' | 'viewer' }
  | { kind: 'coworker'; coworkerId: string; runId: string; temporary?: boolean }
  | {
      kind: 'aggregate_wiring';
      aggregateId: string;
      subscriptionId: string;
      triggeredBy: { kind: 'human' | 'coworker' | 'system'; id: string };
    }
  | { kind: 'system'; service: string };

export type GrantRule = {
  /** Exact instanceId, componentKind, prefix wildcard like 'connector.*', or '*' */
  target: string;
  /** Exact commandId, mode ('read' | 'propose' | 'mutate'), 'snapshot', or '*' */
  allow: string[];
  scope: ComponentScope;
};

export type EffectiveGrants = {
  actorKey: string;
  rules: GrantRule[];
  computedAt: string;
};

export type PolicyProfile = 'conservative' | 'balanced' | 'autonomous';

export type GovernanceMode =
  | 'AUTO_PASS'
  | 'OPTIMISTIC_UNDO'
  | 'DEFERRED_REVIEW'
  | 'HARD_GATE'
  | 'DENY';

export type GovernanceDecision = {
  mode: GovernanceMode;
  reason: string;
  matchedRule: string;
  /** True if decision was forced by a Ring 0 non-overridable invariant. */
  ring0Enforced: boolean;
  leaseIdUsed?: string;
};

export type ScopedLease = {
  id: string;
  grantedByUserId: string;
  actorId: string;
  targetFilter: { componentId?: string; componentKind?: string };
  commandIds: string[];
  scope: ComponentScope;
  maxUses?: number;
  usedCount: number;
  expiresAt: string;
  revokedAt?: string;
};

export type DiscoverFilter = {
  scope?: ComponentScope;
  kinds?: string[];
  tags?: string[];
  projectableOnly?: boolean;
  includeDegraded?: boolean;
};

export type CommandEnvelope = {
  actor: Actor;
  targetId: string;
  commandId: string;
  args: Record<string, unknown>;
  idempotencyKey: string;
  expectedRevision?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Causal tracing for audit & cycle detection */
  traceId: string;
  correlationId: string;
  causationId?: string;
  causationDepth?: number;
  visitedEdges?: string[];
  /** Optional provenance anchor linking back to Chat MVP ContextSnapshot or Memory */
  contextSnapshotId?: string;
};

export type ExecutionReceipt<T = unknown> =
  | {
      status: 'executed';
      traceId: string;
      governance: GovernanceDecision;
      result: Extract<CommandResult<T>, { ok: true }>;
      undoId?: string;
      replayed?: boolean;
    }
  | {
      status: 'failed';
      traceId: string;
      governance: GovernanceDecision;
      error: ComponentError;
    }
  | {
      status: 'denied';
      traceId: string;
      governance: GovernanceDecision;
      error: { kind: 'policy_denied' | 'budget_exceeded'; message: string };
    }
  | {
      status: 'pending_gate';
      traceId: string;
      governance: GovernanceDecision;
      gateId: string;
      summary: string;
      effect: EffectProfile;
    }
  | {
      status: 'deferred_review';
      traceId: string;
      governance: GovernanceDecision;
      reviewId: string;
      summary: string;
    };

export type GateResolution =
  | { decision: 'approve_once'; note?: string }
  | {
      decision: 'approve_with_lease';
      lease: Omit<ScopedLease, 'id' | 'grantedByUserId' | 'usedCount' | 'revokedAt'>;
      note?: string;
    }
  | { decision: 'reject'; reason: string };

export type PendingGateRecord = {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  envelope: Omit<CommandEnvelope, 'signal'>;
  effect: EffectProfile;
  summary: string;
  createdAt: string;
  resolvedAt?: string;
  resolvedByUserId?: string;
  resolutionNote?: string;
};

export type DeferredReviewRecord = {
  id: string;
  traceId: string;
  actor: Actor;
  targetId: string;
  commandId: string;
  args: Record<string, unknown>;
  effect: EffectProfile;
  reason: string;
  status: 'queued' | 'reviewed';
  createdAt: string;
};

export type UndoRecordStatus = 'available' | 'undone' | 'stale_conflict' | 'expired';

export type UndoRecord = {
  id: string;
  traceId: string;
  targetId: string;
  originalCommandId: string;
  actorId: string;
  inverse: InverseHandle;
  status: UndoRecordStatus;
  createdAt: string;
  expiresAt?: string;
  resolvedAt?: string;
  redoId?: string;
};

export type UndoReceipt =
  | { ok: true; undoId: string; newRevision?: string; redoId?: string }
  | {
      ok: false;
      undoId: string;
      kind: 'not_found' | 'already_resolved' | 'policy_denied' | 'stale_conflict' | 'failed';
      message: string;
      currentRevision?: string;
    };

export type EventPriority = 'P0' | 'P1' | 'P2';

export type BusEventEnvelope = {
  id: string;
  type: string;
  priority: EventPriority;
  sourceComponentId: string;
  sourceKind: string;
  scope: ComponentScope;
  occurredAt: string;
  payload: unknown;
  /** Coalescing metadata when multiple bursts were folded */
  mergedCount?: number;
  /** Causal chain & cycle-breaker tracking */
  correlationId: string;
  causationId: string;
  causationDepth: number;
  visitedEdges: string[];
};

export type SubscriptionPredicate = {
  eventTypes: string[];
  sourceComponentIds?: string[];
  sourceKinds?: string[];
  scope?: ComponentScope;
  /** Deterministic exact equality checks on top-level payload keys */
  payloadEquals?: Record<string, string | number | boolean>;
};

export type SubscriptionRule = {
  id: string;
  subscriberId: string;
  subscriberKind: 'coworker' | 'aggregate_wiring' | 'ui_stream' | 'system';
  predicate: SubscriptionPredicate;
  coalesceWindowMs?: number;
  maxWakeupsPerMinute?: number;
  handler: (event: BusEventEnvelope) => Promise<void> | void;
};

export type AuditLogEntry = {
  seq: number;
  at: string;
  kind:
    | 'discover'
    | 'snapshot'
    | 'command_executed'
    | 'command_failed'
    | 'command_denied'
    | 'gate_opened'
    | 'gate_resolved'
    | 'deferred_review'
    | 'undo_executed'
    | 'undo_conflict'
    | 'event_delivered'
    | 'event_throttled'
    | 'cycle_broken'
    | 'missing_inverse_violation';
  traceId: string;
  correlationId: string;
  causationId?: string;
  actor: Actor;
  targetId?: string;
  commandId?: string;
  mode?: CommandMode;
  effect?: EffectProfile;
  governanceMode?: GovernanceMode;
  summary: string;
  meta?: Record<string, unknown>;
};

export type SnapshotBusResult<T = unknown> =
  | { ok: true; snapshot: ComponentSnapshot<T> }
  | { ok: false; error: ComponentError | { kind: 'policy_denied'; message: string } };

/** Uniform Ring 0 Bus interface exposed to UI, Coworkers (Line 2), and Aggregates. */
export interface ThylasBus {
  // Channel 1 · Discovery & Snapshot
  discover(filter: DiscoverFilter, actor: Actor): Promise<ComponentCard[]>;
  describe(targetId: string, depth: 'L0', actor: Actor): Promise<ComponentCard | null>;
  describe(targetId: string, depth: 'L1', actor: Actor): Promise<ComponentIndex | null>;
  describe(
    targetId: string,
    depth: 'L2',
    actor: Actor,
    filter?: { commandIds?: string[]; eventTypes?: string[] },
  ): Promise<ComponentContract | null>;
  snapshot<T = unknown>(
    targetId: string,
    options: SnapshotOptions | undefined,
    actor: Actor,
  ): Promise<SnapshotBusResult<T>>;

  // Channel 2 · Command, Governance & Undo
  invoke<T = unknown>(envelope: CommandEnvelope): Promise<ExecutionReceipt<T>>;
  undo(undoId: string, actor: Actor): Promise<UndoReceipt>;
  resolveGate(
    gateId: string,
    resolution: GateResolution,
    actor: Extract<Actor, { kind: 'human' }>,
  ): Promise<ExecutionReceipt>;
  revokeLease(leaseId: string, actor: Extract<Actor, { kind: 'human' }>): Promise<boolean>;

  // Channel 3 · Typed Event Channel
  subscribe(rule: SubscriptionRule, actor: Actor): { subscriptionId: string };
  unsubscribe(subscriptionId: string): void;

  // Read-Only Audit & Undo Inspection (Phase 2 Meta-Cognition Tap Seam)
  queryAuditLog(filter: {
    correlationId?: string;
    targetId?: string;
    sinceSeq?: number;
    limit?: number;
  }): Promise<AuditLogEntry[]>;
  listUndoRecords(filter: { targetId?: string; status?: UndoRecord['status'] }): Promise<UndoRecord[]>;
}

/* -------------------------------------------------------------------------- */
/* Pure shared helpers                                                        */
/* -------------------------------------------------------------------------- */

export function actorKey(actor: Actor): string {
  switch (actor.kind) {
    case 'human':
      return `human:${actor.userId}`;
    case 'coworker':
      return `coworker:${actor.coworkerId}`;
    case 'aggregate_wiring':
      return `agg:${actor.aggregateId}:${actor.subscriptionId}`;
    case 'system':
      return `system:${actor.service}`;
  }
}

/**
 * Checks whether `outer` scope contains `inner` scope.
 * `global` contains everything; `workspace(ws)` contains its projects/threads.
 */
export function scopeContains(outer: ComponentScope, inner: ComponentScope): boolean {
  if (outer.kind === 'global') return true;
  if (outer.kind === 'workspace') {
    if (inner.kind === 'workspace') return outer.workspaceId === inner.workspaceId;
    if (inner.kind === 'project') return outer.workspaceId === inner.workspaceId;
    if (inner.kind === 'thread') return outer.workspaceId === inner.workspaceId;
    return false;
  }
  if (outer.kind === 'project') {
    return (
      inner.kind === 'project' &&
      outer.workspaceId === inner.workspaceId &&
      outer.projectId === inner.projectId
    );
  }
  if (outer.kind === 'thread') {
    return (
      inner.kind === 'thread' &&
      outer.workspaceId === inner.workspaceId &&
      outer.threadId === inner.threadId
    );
  }
  return inner.kind === 'coworker-private' && outer.coworkerId === inner.coworkerId;
}

/** Matches a grant target pattern (`*`, prefix wildcard `connector.*`, or exact id/kind). */
export function matchesTargetPattern(pattern: string, id: string, kind: string): boolean {
  if (pattern === '*') return true;
  if (pattern.endsWith('.*')) {
    const prefix = pattern.slice(0, -1);
    return kind.startsWith(prefix);
  }
  return pattern === id || pattern === kind;
}
