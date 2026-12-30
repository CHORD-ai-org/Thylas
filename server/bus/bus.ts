/// <reference types="node" />
/**
 * Thylas Bus — Kernel Ring 0 Implementation (Line 1 · W3).
 *
 * Implements the 3 logical channels + 2 ledgers + 7-step deterministic command
 * pipeline defined in `03-bus-spec.md`.
 */
import {
  actorKey,
  scopeContains,
  type Actor,
  type BusEventEnvelope,
  type CommandEnvelope,
  type DeferredReviewRecord,
  type DiscoverFilter,
  type ExecutionReceipt,
  type GateResolution,
  type PendingGateRecord,
  type PolicyProfile,
  type ScopedLease,
  type SnapshotBusResult,
  type ThylasBus,
  type UndoReceipt,
} from '../../src/lib/bus.ts';
import type {
  ComponentCard,
  ComponentContract,
  ComponentIndex,
  ComponentScope,
  InspectFilter,
  SnapshotOptions,
} from '../../src/lib/component.ts';
import {
  DEFAULT_EXECUTE_TIMEOUT_MS,
  type ComponentRegistry,
} from '../components/registry.ts';
import { AuditLog } from './auditLog.ts';
import {
  canDiscoverCard,
  canInvokeCommand,
  canSnapshotCard,
  type GrantResolver,
} from './authz.ts';
import { EventRouter } from './eventRouter.ts';
import { evaluateGovernance, ScopedLeaseStore } from './governance.ts';
import { UndoLedger } from './undoLedger.ts';

export type ThylasBusOptions = {
  registry: ComponentRegistry;
  grantResolver?: GrantResolver;
  defaultPolicyProfile?: PolicyProfile;
  getPolicyProfileForScope?: (scope: ComponentScope) => PolicyProfile | undefined;
  maxCausationDepth?: number;
  nowMs?: () => number;
  nowIso?: () => string;
};

export type ThylasBusRuntime = ThylasBus & {
  listPendingGates(): PendingGateRecord[];
  listDeferredReviews(): DeferredReviewRecord[];
  listLeases(): ScopedLease[];
  getDeferredInbox(subscriptionId: string): BusEventEnvelope[];
  flushCoalescedEvents(): Promise<void>;
  auditLog: AuditLog;
  undoLedger: UndoLedger;
  leaseStore: ScopedLeaseStore;
  eventRouter: EventRouter;
};

export function createThylasBus(options: ThylasBusOptions): ThylasBusRuntime {
  const { registry } = options;
  const grantResolver: GrantResolver = options.grantResolver ?? {};
  const defaultProfile: PolicyProfile = options.defaultPolicyProfile ?? 'balanced';
  const nowMs = options.nowMs ?? (() => Date.now());
  const nowIso = options.nowIso ?? (() => new Date().toISOString());

  const auditLog = new AuditLog();
  const undoLedger = new UndoLedger();
  const leaseStore = new ScopedLeaseStore();
  const eventRouter = new EventRouter({
    auditLog,
    maxCausationDepth: options.maxCausationDepth,
    nowMs,
    nowIso,
    getCoalesceKey: (componentId, eventType) => {
      const comp = registry.get(componentId);
      if (!comp) return undefined;
      const contract = comp.inspect('L2', { eventTypes: [eventType] });
      return contract.emits[0]?.coalesceKey;
    },
  });

  const busIdempotencyCache = new Map<string, ExecutionReceipt>();
  const pendingGates = new Map<string, PendingGateRecord>();
  const deferredReviews: DeferredReviewRecord[] = [];
  let gateSeq = 0;
  let reviewSeq = 0;

  function policyForScope(scope: ComponentScope): PolicyProfile {
    return options.getPolicyProfileForScope?.(scope) ?? defaultProfile;
  }

  function idemCacheKey(envelope: CommandEnvelope): string {
    return `${actorKey(envelope.actor)}::${envelope.targetId}::${envelope.commandId}::${envelope.idempotencyKey}`;
  }

  async function executeAfterGovernance<T>(
    envelope: CommandEnvelope,
    governance: ReturnType<typeof evaluateGovernance>,
    skipIdemCacheWrite = false,
  ): Promise<ExecutionReceipt<T>> {
    const comp = registry.get(envelope.targetId);
    if (!comp) {
      return {
        status: 'failed',
        traceId: envelope.traceId,
        governance,
        error: {
          kind: 'not_found',
          message: `Component "${envelope.targetId}" not found`,
          retryable: false,
        },
      };
    }

    const card = comp.inspect('L0');
    const l1 = comp.inspect('L1');
    const cmd = l1.commands.find((c) => c.id === envelope.commandId);
    if (!cmd) {
      return {
        status: 'failed',
        traceId: envelope.traceId,
        governance,
        error: {
          kind: 'not_found',
          message: `Command "${envelope.commandId}" not found on "${envelope.targetId}"`,
          retryable: false,
        },
      };
    }

    // Consume ScopedLease immediately before executing
    if (governance.leaseIdUsed) {
      leaseStore.consume(governance.leaseIdUsed);
    }

    const result = await comp.execute<T>(envelope.commandId, envelope.args, {
      idempotencyKey: envelope.idempotencyKey,
      expectedRevision: envelope.expectedRevision,
      traceId: envelope.traceId,
      issuedAt: nowIso(),
      timeoutMs: envelope.timeoutMs ?? DEFAULT_EXECUTE_TIMEOUT_MS,
      signal: envelope.signal,
    });

    if (!result.ok) {
      auditLog.append({
        at: nowIso(),
        kind: 'command_failed',
        traceId: envelope.traceId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId,
        actor: envelope.actor,
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        mode: cmd.mode,
        effect: cmd.effect,
        governanceMode: governance.mode,
        summary: `Command "${cmd.id}" failed (${result.error.kind}): ${result.error.message}`,
      });
      return {
        status: 'failed',
        traceId: envelope.traceId,
        governance,
        error: result.error,
      };
    }

    // Ring 0 honest inverse verification
    let undoId: string | undefined;
    if (governance.mode === 'OPTIMISTIC_UNDO' && cmd.effect.reversibility === 'reversible' && !result.inverse) {
      auditLog.append({
        at: nowIso(),
        kind: 'missing_inverse_violation',
        traceId: envelope.traceId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId,
        actor: envelope.actor,
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        mode: cmd.mode,
        effect: cmd.effect,
        governanceMode: governance.mode,
        summary: `Component "${envelope.targetId}" declared "${cmd.id}" reversible but omitted InverseHandle`,
      });
    } else if (result.inverse) {
      const rec = undoLedger.register({
        traceId: envelope.traceId,
        targetId: envelope.targetId,
        originalCommandId: envelope.commandId,
        actorId: actorKey(envelope.actor),
        inverse: result.inverse,
        createdAt: nowIso(),
      });
      undoId = rec.id;
    }

    auditLog.append({
      at: nowIso(),
      kind: 'command_executed',
      traceId: envelope.traceId,
      correlationId: envelope.correlationId,
      causationId: envelope.causationId,
      actor: envelope.actor,
      targetId: envelope.targetId,
      commandId: envelope.commandId,
      mode: cmd.mode,
      effect: cmd.effect,
      governanceMode: governance.mode,
      summary: `Executed "${cmd.id}" on "${envelope.targetId}"`,
      meta: {
        ...(result.revision ? { revision: result.revision } : {}),
        ...(undoId ? { undoId } : {}),
        ...(envelope.contextSnapshotId ? { contextSnapshotId: envelope.contextSnapshotId } : {}),
      },
    });

    // Step 7: Emit domain events through EventRouter with causal tracking
    if (result.events && result.events.length > 0) {
      const baseDepth = envelope.causationDepth ?? 0;
      const baseEdges = envelope.visitedEdges ?? [];
      for (const evt of result.events) {
        await eventRouter.publish({
          type: evt.type,
          priority: envelope.actor.kind === 'human' ? 'P1' : 'P2',
          sourceComponentId: envelope.targetId,
          sourceKind: card.kind,
          scope: card.scope,
          occurredAt: evt.occurredAt,
          payload: evt.payload,
          correlationId: envelope.correlationId,
          causationId: envelope.traceId,
          causationDepth: baseDepth + 1,
          visitedEdges: baseEdges,
        });
      }
    }

    const receipt: ExecutionReceipt<T> = {
      status: 'executed',
      traceId: envelope.traceId,
      governance,
      result,
      ...(undoId ? { undoId } : {}),
    };

    if (!skipIdemCacheWrite && envelope.idempotencyKey && cmd.effect.idempotency === 'keyed') {
      busIdempotencyCache.set(idemCacheKey(envelope), receipt as ExecutionReceipt);
    }

    return receipt;
  }

  async function discover(filter: DiscoverFilter, actor: Actor): Promise<ComponentCard[]> {
    const cards: ComponentCard[] = [];
    for (const inst of registry.list({ projectableOnly: filter.projectableOnly })) {
      const card = inst.inspect('L0');
      if (filter.scope && !scopeContains(filter.scope, card.scope)) continue;
      if (filter.kinds && !filter.kinds.includes(card.kind)) continue;
      if (filter.tags && !filter.tags.every((t) => card.tags.includes(t))) continue;
      if (filter.includeDegraded === false && (card.health === 'degraded' || card.health === 'unavailable')) {
        continue;
      }
      // Zero-Leak discovery filtering
      if (!canDiscoverCard(actor, card, grantResolver)) continue;
      cards.push(card);
    }
    auditLog.append({
      at: nowIso(),
      kind: 'discover',
      traceId: `disc-${nowMs()}`,
      correlationId: `disc-${nowMs()}`,
      actor,
      summary: `Discovered ${cards.length} visible component(s)`,
    });
    return cards;
  }

  async function describe(targetId: string, depth: 'L0', actor: Actor): Promise<ComponentCard | null>;
  async function describe(targetId: string, depth: 'L1', actor: Actor): Promise<ComponentIndex | null>;
  async function describe(
    targetId: string,
    depth: 'L2',
    actor: Actor,
    filter?: InspectFilter,
  ): Promise<ComponentContract | null>;
  async function describe(
    targetId: string,
    depth: 'L0' | 'L1' | 'L2',
    actor: Actor,
    filter?: InspectFilter,
  ): Promise<ComponentCard | ComponentIndex | ComponentContract | null> {
    const inst = registry.get(targetId);
    if (!inst) return null;
    const card = inst.inspect('L0');
    if (!canDiscoverCard(actor, card, grantResolver)) return null;

    if (depth === 'L0') return card;

    if (depth === 'L1') {
      const l1 = inst.inspect('L1');
      return {
        ...l1,
        commands: l1.commands.filter((cmd) => canInvokeCommand(actor, card, cmd, grantResolver)),
      };
    }

    const l2 = inst.inspect('L2', filter);
    return {
      ...l2,
      commands: l2.commands.filter((cmd) => canInvokeCommand(actor, card, cmd, grantResolver)),
    };
  }

  async function snapshot<T = unknown>(
    targetId: string,
    options: SnapshotOptions | undefined,
    actor: Actor,
  ): Promise<SnapshotBusResult<T>> {
    const inst = registry.get(targetId);
    if (!inst) {
      return {
        ok: false,
        error: { kind: 'not_found', message: `Component "${targetId}" not found`, retryable: false },
      };
    }
    const card = inst.inspect('L0');
    if (!canSnapshotCard(actor, card, grantResolver)) {
      return {
        ok: false,
        error: {
          kind: 'policy_denied',
          message: `Actor "${actorKey(actor)}" lacks snapshot permission on "${targetId}"`,
        },
      };
    }
    const snap = await inst.snapshot<T>(options);
    auditLog.append({
      at: nowIso(),
      kind: 'snapshot',
      traceId: `snap-${nowMs()}`,
      correlationId: `snap-${nowMs()}`,
      actor,
      targetId,
      summary: snap.notModified
        ? `Snapshot probe not modified (${snap.revision})`
        : `Captured snapshot (${snap.revision}, truncated=${snap.truncated})`,
    });
    return { ok: true, snapshot: snap };
  }

  async function invoke<T = unknown>(envelope: CommandEnvelope): Promise<ExecutionReceipt<T>> {
    // Step 1: Target & command lookup
    const inst = registry.get(envelope.targetId);
    if (!inst) {
      return {
        status: 'failed',
        traceId: envelope.traceId,
        governance: {
          mode: 'DENY',
          reason: 'Target component does not exist',
          matchedRule: 'ring0.target_missing',
          ring0Enforced: true,
        },
        error: {
          kind: 'not_found',
          message: `Component "${envelope.targetId}" not found`,
          retryable: false,
        },
      };
    }

    const card = inst.inspect('L0');
    const l1 = inst.inspect('L1');
    const cmd = l1.commands.find((c) => c.id === envelope.commandId);
    if (!cmd) {
      return {
        status: 'failed',
        traceId: envelope.traceId,
        governance: {
          mode: 'DENY',
          reason: 'Target command does not exist',
          matchedRule: 'ring0.command_missing',
          ring0Enforced: true,
        },
        error: {
          kind: 'not_found',
          message: `Command "${envelope.commandId}" not found on "${envelope.targetId}"`,
          retryable: false,
        },
      };
    }

    // Step 2: Bus-level idempotency & pending gate replay
    const cacheKey = idemCacheKey(envelope);
    if (envelope.idempotencyKey) {
      const cached = busIdempotencyCache.get(cacheKey);
      if (cached) {
        if (cached.status === 'pending_gate') {
          return cached as ExecutionReceipt<T>;
        }
        if (cached.status === 'executed') {
          return { ...(cached as Extract<ExecutionReceipt<T>, { status: 'executed' }>), replayed: true };
        }
      }
    }

    // Step 3: Real-time 3-way AuthZ & budget check
    if (!canInvokeCommand(envelope.actor, card, cmd, grantResolver)) {
      const gov = {
        mode: 'DENY' as const,
        reason: `Actor "${actorKey(envelope.actor)}" denied "${cmd.id}" on "${envelope.targetId}"`,
        matchedRule: 'ring0.authz_denied',
        ring0Enforced: true,
      };
      auditLog.append({
        at: nowIso(),
        kind: 'command_denied',
        traceId: envelope.traceId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId,
        actor: envelope.actor,
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        mode: cmd.mode,
        effect: cmd.effect,
        governanceMode: 'DENY',
        summary: gov.reason,
      });
      return {
        status: 'denied',
        traceId: envelope.traceId,
        governance: gov,
        error: { kind: 'policy_denied', message: gov.reason },
      };
    }

    if (grantResolver.checkBudget) {
      const budgetCheck = grantResolver.checkBudget(envelope.actor, card, cmd);
      if (!budgetCheck.ok) {
        const gov = {
          mode: 'DENY' as const,
          reason: budgetCheck.message,
          matchedRule: 'ring0.budget_exceeded',
          ring0Enforced: true,
        };
        auditLog.append({
          at: nowIso(),
          kind: 'command_denied',
          traceId: envelope.traceId,
          correlationId: envelope.correlationId,
          causationId: envelope.causationId,
          actor: envelope.actor,
          targetId: envelope.targetId,
          commandId: envelope.commandId,
          mode: cmd.mode,
          effect: cmd.effect,
          governanceMode: 'DENY',
          summary: budgetCheck.message,
        });
        return {
          status: 'denied',
          traceId: envelope.traceId,
          governance: gov,
          error: { kind: 'budget_exceeded', message: budgetCheck.message },
        };
      }
    }

    // Step 4: Deterministic Governance Evaluation
    const governance = evaluateGovernance({
      actor: envelope.actor,
      card,
      cmd,
      args: envelope.args,
      profile: policyForScope(card.scope),
      leaseStore,
      nowMs: nowMs(),
    });

    if (governance.mode === 'HARD_GATE') {
      gateSeq += 1;
      const gateId = `gate-${gateSeq}`;
      const serializableEnvelope: Omit<CommandEnvelope, 'signal'> = { ...envelope };
      delete (serializableEnvelope as { signal?: AbortSignal }).signal;
      const summary = `${cmd.id} on ${envelope.targetId} (${cmd.effect.mutation}/${cmd.effect.reversibility})`;
      pendingGates.set(gateId, {
        id: gateId,
        status: 'pending',
        envelope: structuredClone(serializableEnvelope),
        effect: { ...cmd.effect },
        summary,
        createdAt: nowIso(),
      });
      auditLog.append({
        at: nowIso(),
        kind: 'gate_opened',
        traceId: envelope.traceId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId,
        actor: envelope.actor,
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        mode: cmd.mode,
        effect: cmd.effect,
        governanceMode: 'HARD_GATE',
        summary: `Opened HARD_GATE "${gateId}": ${governance.reason}`,
        meta: { gateId },
      });
      await eventRouter.publish({
        type: 'bus.gate_opened',
        priority: 'P0',
        sourceComponentId: 'bus.ring0',
        sourceKind: 'bus.kernel',
        scope: card.scope,
        payload: { gateId, targetId: envelope.targetId, commandId: envelope.commandId, summary },
        correlationId: envelope.correlationId,
        causationId: envelope.traceId,
        causationDepth: (envelope.causationDepth ?? 0) + 1,
        visitedEdges: envelope.visitedEdges ?? [],
      });
      const gateReceipt: ExecutionReceipt<T> = {
        status: 'pending_gate',
        traceId: envelope.traceId,
        governance,
        gateId,
        summary,
        effect: { ...cmd.effect },
      };
      if (envelope.idempotencyKey) {
        busIdempotencyCache.set(cacheKey, gateReceipt as ExecutionReceipt);
      }
      return gateReceipt;
    }

    if (governance.mode === 'DEFERRED_REVIEW') {
      reviewSeq += 1;
      const reviewId = `review-${reviewSeq}`;
      const summary = `Deferred review for ${cmd.id} on ${envelope.targetId}`;
      deferredReviews.push({
        id: reviewId,
        traceId: envelope.traceId,
        actor: structuredClone(envelope.actor),
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        args: structuredClone(envelope.args),
        effect: { ...cmd.effect },
        reason: governance.reason,
        status: 'queued',
        createdAt: nowIso(),
      });
      auditLog.append({
        at: nowIso(),
        kind: 'deferred_review',
        traceId: envelope.traceId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId,
        actor: envelope.actor,
        targetId: envelope.targetId,
        commandId: envelope.commandId,
        mode: cmd.mode,
        effect: cmd.effect,
        governanceMode: 'DEFERRED_REVIEW',
        summary,
        meta: { reviewId },
      });
      return {
        status: 'deferred_review',
        traceId: envelope.traceId,
        governance,
        reviewId,
        summary,
      };
    }

    // Steps 5–7: Execute, record Undo & Audit, publish Events
    return executeAfterGovernance<T>(envelope, governance);
  }

  async function undo(undoId: string, actor: Actor): Promise<UndoReceipt> {
    const rec = undoLedger.get(undoId);
    if (!rec) {
      return { ok: false, undoId, kind: 'not_found', message: `Undo record "${undoId}" not found` };
    }
    if (rec.status !== 'available') {
      return {
        ok: false,
        undoId,
        kind: 'already_resolved',
        message: `Undo record "${undoId}" is already ${rec.status}`,
      };
    }

    const comp = registry.get(rec.targetId);
    if (!comp) {
      return { ok: false, undoId, kind: 'failed', message: `Target component "${rec.targetId}" no longer exists` };
    }
    const card = comp.inspect('L0');
    const l1 = comp.inspect('L1');
    const invCmd = l1.commands.find((c) => c.id === rec.inverse.commandId);
    if (!invCmd) {
      return {
        ok: false,
        undoId,
        kind: 'failed',
        message: `Inverse command "${rec.inverse.commandId}" not found on "${rec.targetId}"`,
      };
    }

    const isOwner = actor.kind === 'human' && actor.role === 'owner';
    const isOriginal = actorKey(actor) === rec.actorId;
    if (!isOwner && !isOriginal && !canInvokeCommand(actor, card, invCmd, grantResolver)) {
      return {
        ok: false,
        undoId,
        kind: 'policy_denied',
        message: `Actor "${actorKey(actor)}" is not permitted to undo "${undoId}"`,
      };
    }

    // Execute InverseHandle strictly preserving mandatory expectedRevision guard
    const result = await comp.execute(rec.inverse.commandId, rec.inverse.args, {
      idempotencyKey: `undo:${undoId}`,
      expectedRevision: rec.inverse.expectedRevision,
      traceId: `undo-trace-${undoId}`,
      issuedAt: nowIso(),
      timeoutMs: DEFAULT_EXECUTE_TIMEOUT_MS,
    });

    if (!result.ok) {
      if (result.error.kind === 'conflict') {
        undoLedger.updateStatus(undoId, 'stale_conflict', nowIso());
        auditLog.append({
          at: nowIso(),
          kind: 'undo_conflict',
          traceId: `undo-trace-${undoId}`,
          correlationId: rec.traceId,
          actor,
          targetId: rec.targetId,
          commandId: rec.inverse.commandId,
          summary: `Undo "${undoId}" rejected due to newer revision (${result.error.currentRevision ?? 'unknown'})`,
        });
        return {
          ok: false,
          undoId,
          kind: 'stale_conflict',
          message: result.error.message,
          ...(result.error.currentRevision ? { currentRevision: result.error.currentRevision } : {}),
        };
      }
      return { ok: false, undoId, kind: 'failed', message: result.error.message };
    }

    let redoId: string | undefined;
    if (result.inverse) {
      const redoRec = undoLedger.register({
        traceId: `undo-trace-${undoId}`,
        targetId: rec.targetId,
        originalCommandId: rec.inverse.commandId,
        actorId: actorKey(actor),
        inverse: result.inverse,
        createdAt: nowIso(),
      });
      redoId = redoRec.id;
    }

    undoLedger.updateStatus(undoId, 'undone', nowIso(), redoId);
    auditLog.append({
      at: nowIso(),
      kind: 'undo_executed',
      traceId: `undo-trace-${undoId}`,
      correlationId: rec.traceId,
      actor,
      targetId: rec.targetId,
      commandId: rec.inverse.commandId,
      summary: `Undid "${undoId}" (${rec.originalCommandId})`,
      meta: { ...(redoId ? { redoId } : {}), ...(result.revision ? { newRevision: result.revision } : {}) },
    });
    await eventRouter.publish({
      type: 'bus.command_undone',
      priority: 'P1',
      sourceComponentId: rec.targetId,
      sourceKind: card.kind,
      scope: card.scope,
      payload: { undoId, originalCommandId: rec.originalCommandId, newRevision: result.revision },
      correlationId: rec.traceId,
      causationId: `undo-trace-${undoId}`,
      causationDepth: 1,
      visitedEdges: [],
    });

    return {
      ok: true,
      undoId,
      ...(result.revision ? { newRevision: result.revision } : {}),
      ...(redoId ? { redoId } : {}),
    };
  }

  async function resolveGate(
    gateId: string,
    resolution: GateResolution,
    actor: Extract<Actor, { kind: 'human' }>,
  ): Promise<ExecutionReceipt> {
    const gate = pendingGates.get(gateId);
    if (!gate || gate.status !== 'pending') {
      return {
        status: 'failed',
        traceId: `gate-resolve-${gateId}`,
        governance: {
          mode: 'DENY',
          reason: gate ? `Gate "${gateId}" is already ${gate.status}` : `Gate "${gateId}" not found`,
          matchedRule: 'ring0.gate_invalid',
          ring0Enforced: true,
        },
        error: {
          kind: gate ? 'precondition_failed' : 'not_found',
          message: gate ? `Gate "${gateId}" is already ${gate.status}` : `Gate "${gateId}" not found`,
          retryable: false,
        },
      };
    }

    gate.resolvedAt = nowIso();
    gate.resolvedByUserId = actor.userId;

    if (resolution.decision === 'reject') {
      gate.status = 'rejected';
      gate.resolutionNote = resolution.reason;
      auditLog.append({
        at: nowIso(),
        kind: 'gate_resolved',
        traceId: gate.envelope.traceId,
        correlationId: gate.envelope.correlationId,
        actor,
        targetId: gate.envelope.targetId,
        commandId: gate.envelope.commandId,
        governanceMode: 'DENY',
        summary: `Rejected gate "${gateId}": ${resolution.reason}`,
        meta: { gateId, decision: 'reject' },
      });
      return {
        status: 'denied',
        traceId: gate.envelope.traceId,
        governance: {
          mode: 'DENY',
          reason: resolution.reason,
          matchedRule: 'gate.rejected',
          ring0Enforced: false,
        },
        error: { kind: 'policy_denied', message: `Gate rejected: ${resolution.reason}` },
      };
    }

    gate.status = 'approved';
    gate.resolutionNote = resolution.note;
    let leaseIdUsed: string | undefined;
    if (resolution.decision === 'approve_with_lease') {
      const lease = leaseStore.create({
        grantedByUserId: actor.userId,
        spec: resolution.lease,
      });
      leaseIdUsed = lease.id;
    }

    auditLog.append({
      at: nowIso(),
      kind: 'gate_resolved',
      traceId: gate.envelope.traceId,
      correlationId: gate.envelope.correlationId,
      actor,
      targetId: gate.envelope.targetId,
      commandId: gate.envelope.commandId,
      governanceMode: 'AUTO_PASS',
      summary: `Approved gate "${gateId}" (${resolution.decision})`,
      meta: { gateId, decision: resolution.decision, ...(leaseIdUsed ? { leaseIdUsed } : {}) },
    });

    const clearedGov = {
      mode: 'AUTO_PASS' as const,
      reason: `Approved via gate "${gateId}" (${resolution.decision})`,
      matchedRule: leaseIdUsed ? 'gate.approved_with_lease' : 'gate.approved_once',
      ring0Enforced: false,
      ...(leaseIdUsed ? { leaseIdUsed } : {}),
    };

    return executeAfterGovernance(gate.envelope, clearedGov, false);
  }

  return {
    discover,
    describe,
    snapshot,
    invoke,
    undo,
    resolveGate,
    async revokeLease(leaseId, actor) {
      const revoked = leaseStore.revoke(leaseId, nowIso());
      if (revoked) {
        auditLog.append({
          at: nowIso(),
          kind: 'gate_resolved',
          traceId: `revoke-${leaseId}`,
          correlationId: `revoke-${leaseId}`,
          actor,
          summary: `Revoked ScopedLease "${leaseId}"`,
        });
      }
      return revoked;
    },
    subscribe: (rule, actor) => eventRouter.subscribe(rule, actor),
    unsubscribe: (subscriptionId) => eventRouter.unsubscribe(subscriptionId),
    queryAuditLog: async (filter) => auditLog.query(filter),
    listUndoRecords: async (filter) => undoLedger.list(filter),
    listPendingGates: () => [...pendingGates.values()].map((g) => structuredClone(g)),
    listDeferredReviews: () => deferredReviews.map((r) => structuredClone(r)),
    listLeases: () => leaseStore.list(),
    getDeferredInbox: (subId) => eventRouter.getDeferredInbox(subId),
    flushCoalescedEvents: () => eventRouter.flushAll(),
    auditLog,
    undoLedger,
    leaseStore,
    eventRouter,
  };
}
