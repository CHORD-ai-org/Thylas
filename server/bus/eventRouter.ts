/// <reference types="node" />
/**
 * Ring 0 Typed Event Router with 5 Deterministic Runaway Guardrails (Line 1 · W3):
 * 1. Deterministic Predicate Filter (zero LLM cost)
 * 2. Time-Window Coalescing (using Component-declared `coalesceKey` when available)
 * 3. 3-Tier Priority Scheduling (P0 > P1 > P2)
 * 4. Sliding-Window Wake-up Quota (`maxWakeupsPerMinute`, overflowing to `deferredInbox`)
 * 5. Causal Chain & Cycle Breaker (`causationDepth > maxDepth` OR duplicate `visitedEdges`)
 */
import {
  scopeContains,
  type Actor,
  type BusEventEnvelope,
  type EventPriority,
  type SubscriptionPredicate,
  type SubscriptionRule,
} from '../../src/lib/bus.ts';
import type { AuditLog } from './auditLog.ts';

export const DEFAULT_MAX_CAUSATION_DEPTH = 8;

type RegisteredSub = {
  rule: SubscriptionRule;
  owner: Actor;
  wakeupTimestampsMs: number[];
  deferredInbox: BusEventEnvelope[];
  coalesceBuckets: Map<string, { event: BusEventEnvelope; timer?: ReturnType<typeof setTimeout> }>;
};

export type EventRouterOptions = {
  auditLog: AuditLog;
  maxCausationDepth?: number;
  nowMs?: () => number;
  nowIso?: () => string;
  getCoalesceKey?: (sourceComponentId: string, eventType: string) => string | undefined;
};

const PRIORITY_RANK: Record<EventPriority, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
};

function matchesPredicate(predicate: SubscriptionPredicate, event: BusEventEnvelope): boolean {
  if (
    !predicate.eventTypes.includes('*') &&
    !predicate.eventTypes.includes(event.type)
  ) {
    return false;
  }
  if (
    predicate.sourceComponentIds &&
    !predicate.sourceComponentIds.includes(event.sourceComponentId)
  ) {
    return false;
  }
  if (predicate.sourceKinds && !predicate.sourceKinds.includes(event.sourceKind)) {
    return false;
  }
  if (predicate.scope && !scopeContains(predicate.scope, event.scope)) {
    return false;
  }
  if (predicate.payloadEquals) {
    if (typeof event.payload !== 'object' || event.payload === null) return false;
    const obj = event.payload as Record<string, unknown>;
    for (const [key, expected] of Object.entries(predicate.payloadEquals)) {
      if (obj[key] !== expected) return false;
    }
  }
  return true;
}

function buildCoalesceBucketKey(
  event: BusEventEnvelope,
  coalesceKeyField: string | undefined,
): string {
  const base = `${event.sourceComponentId}::${event.type}`;
  if (coalesceKeyField && typeof event.payload === 'object' && event.payload !== null) {
    const val = (event.payload as Record<string, unknown>)[coalesceKeyField];
    if (val !== undefined && val !== null) {
      return `${base}::${String(val)}`;
    }
  }
  return base;
}

export class EventRouter {
  private readonly subs = new Map<string, RegisteredSub>();
  private readonly auditLog: AuditLog;
  private readonly maxCausationDepth: number;
  private readonly nowMs: () => number;
  private readonly nowIso: () => string;
  private readonly getCoalesceKey?: EventRouterOptions['getCoalesceKey'];
  private eventSeq = 0;

  constructor(options: EventRouterOptions) {
    this.auditLog = options.auditLog;
    this.maxCausationDepth = options.maxCausationDepth ?? DEFAULT_MAX_CAUSATION_DEPTH;
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
    this.getCoalesceKey = options.getCoalesceKey;
  }

  subscribe(rule: SubscriptionRule, owner: Actor): { subscriptionId: string } {
    this.subs.set(rule.id, {
      rule,
      owner,
      wakeupTimestampsMs: [],
      deferredInbox: [],
      coalesceBuckets: new Map(),
    });
    return { subscriptionId: rule.id };
  }

  unsubscribe(subscriptionId: string): void {
    const sub = this.subs.get(subscriptionId);
    if (!sub) return;
    for (const bucket of sub.coalesceBuckets.values()) {
      if (bucket.timer !== undefined) clearTimeout(bucket.timer);
    }
    sub.coalesceBuckets.clear();
    this.subs.delete(subscriptionId);
  }

  getDeferredInbox(subscriptionId: string): BusEventEnvelope[] {
    return (this.subs.get(subscriptionId)?.deferredInbox ?? []).map((e) => structuredClone(e));
  }

  /** Flushes any pending coalesced event buckets immediately (useful for shutdown/tests). */
  async flushAll(): Promise<void> {
    const jobs: Array<Promise<void>> = [];
    for (const sub of this.subs.values()) {
      for (const [key, bucket] of [...sub.coalesceBuckets.entries()]) {
        if (bucket.timer !== undefined) clearTimeout(bucket.timer);
        sub.coalesceBuckets.delete(key);
        jobs.push(this.deliverFinal(sub, bucket.event).then(() => {}));
      }
    }
    await Promise.all(jobs);
  }

  async publish(params: {
    type: string;
    priority: EventPriority;
    sourceComponentId: string;
    sourceKind: string;
    scope: BusEventEnvelope['scope'];
    occurredAt?: string;
    payload: unknown;
    correlationId: string;
    causationId: string;
    causationDepth: number;
    visitedEdges: string[];
  }): Promise<{ delivered: number; throttled: number; broken: number }> {
    this.eventSeq += 1;
    const event: BusEventEnvelope = {
      id: `evt-${this.eventSeq}`,
      type: params.type,
      priority: params.priority,
      sourceComponentId: params.sourceComponentId,
      sourceKind: params.sourceKind,
      scope: structuredClone(params.scope),
      occurredAt: params.occurredAt ?? this.nowIso(),
      payload: structuredClone(params.payload),
      correlationId: params.correlationId,
      causationId: params.causationId,
      causationDepth: params.causationDepth,
      visitedEdges: [...params.visitedEdges],
    };

    // Guardrail 1: Deterministic predicate filter
    const matched = [...this.subs.values()].filter((sub) => matchesPredicate(sub.rule.predicate, event));
    if (matched.length === 0) return { delivered: 0, throttled: 0, broken: 0 };

    // Guardrail 3: Deliver in P0 > P1 > P2 order (subscribers sorted by event priority / kind)
    matched.sort((a, b) => {
      const rankA = a.rule.subscriberKind === 'system' ? 0 : a.rule.subscriberKind === 'ui_stream' ? 1 : 2;
      const rankB = b.rule.subscriberKind === 'system' ? 0 : b.rule.subscriberKind === 'ui_stream' ? 1 : 2;
      return PRIORITY_RANK[event.priority] === 0 ? rankA - rankB : rankA - rankB;
    });

    let delivered = 0;
    let throttled = 0;
    let broken = 0;

    for (const sub of matched) {
      // Guardrail 5: Causal depth & Cycle Breaker
      const edge = `${event.sourceComponentId}:${event.type}->${sub.rule.subscriberId}`;
      const isCycle = event.visitedEdges.includes(edge);
      const tooDeep = event.causationDepth > this.maxCausationDepth;

      if (event.type !== 'bus.cycle_broken' && (isCycle || tooDeep)) {
        broken += 1;
        this.auditLog.append({
          at: this.nowIso(),
          kind: 'cycle_broken',
          traceId: event.id,
          correlationId: event.correlationId,
          causationId: event.causationId,
          actor: sub.owner,
          targetId: event.sourceComponentId,
          summary: isCycle
            ? `Cycle breaker stopped repeating edge "${edge}"`
            : `Cycle breaker stopped chain exceeding maxDepth (${this.maxCausationDepth}) at depth ${event.causationDepth}`,
          meta: { edge, causationDepth: event.causationDepth, reason: isCycle ? 'edge_cycle' : 'max_depth' },
        });
        await this.publishCycleBrokenAlert(event, edge, isCycle ? 'edge_cycle' : 'max_depth');
        continue;
      }

      const nextEnvelope: BusEventEnvelope = {
        ...structuredClone(event),
        visitedEdges: [...event.visitedEdges, edge],
      };

      // Guardrail 2: Time-window coalescing
      const windowMs = sub.rule.coalesceWindowMs ?? 0;
      if (windowMs > 0) {
        const keyField = this.getCoalesceKey?.(event.sourceComponentId, event.type);
        const bucketKey = buildCoalesceBucketKey(nextEnvelope, keyField);
        const existing = sub.coalesceBuckets.get(bucketKey);
        if (existing) {
          existing.event = {
            ...nextEnvelope,
            mergedCount: (existing.event.mergedCount ?? 1) + 1,
          };
        } else {
          const entry: { event: BusEventEnvelope; timer?: ReturnType<typeof setTimeout> } = {
            event: { ...nextEnvelope, mergedCount: 1 },
          };
          entry.timer = setTimeout(() => {
            const live = sub.coalesceBuckets.get(bucketKey);
            if (!live) return;
            sub.coalesceBuckets.delete(bucketKey);
            void this.deliverFinal(sub, live.event);
          }, windowMs);
          sub.coalesceBuckets.set(bucketKey, entry);
        }
        delivered += 1;
        continue;
      }

      const outcome = await this.deliverFinal(sub, nextEnvelope);
      if (outcome === 'delivered') delivered += 1;
      else throttled += 1;
    }

    return { delivered, throttled, broken };
  }

  private async deliverFinal(
    sub: RegisteredSub,
    event: BusEventEnvelope,
  ): Promise<'delivered' | 'throttled'> {
    // Guardrail 4: Sliding-window per-subscriber wake-up token bucket
    const limit = sub.rule.maxWakeupsPerMinute;
    if (limit !== undefined && limit >= 0) {
      const now = this.nowMs();
      sub.wakeupTimestampsMs = sub.wakeupTimestampsMs.filter((ts) => now - ts < 60_000);
      if (sub.wakeupTimestampsMs.length >= limit) {
        sub.deferredInbox.push(structuredClone(event));
        this.auditLog.append({
          at: this.nowIso(),
          kind: 'event_throttled',
          traceId: event.id,
          correlationId: event.correlationId,
          causationId: event.causationId,
          actor: sub.owner,
          targetId: event.sourceComponentId,
          summary: `Subscriber "${sub.rule.subscriberId}" exceeded wake-up quota (${limit}/min); queued in deferred_inbox`,
          meta: { eventType: event.type, subscriberId: sub.rule.subscriberId },
        });
        return 'throttled';
      }
      sub.wakeupTimestampsMs.push(now);
    }

    await sub.rule.handler(structuredClone(event));
    this.auditLog.append({
      at: this.nowIso(),
      kind: 'event_delivered',
      traceId: event.id,
      correlationId: event.correlationId,
      causationId: event.causationId,
      actor: sub.owner,
      targetId: event.sourceComponentId,
      summary: `Delivered "${event.type}" to "${sub.rule.subscriberId}"`,
      meta: {
        subscriberId: sub.rule.subscriberId,
        ...(event.mergedCount && event.mergedCount > 1 ? { mergedCount: event.mergedCount } : {}),
      },
    });
    return 'delivered';
  }

  private async publishCycleBrokenAlert(
    origin: BusEventEnvelope,
    edge: string,
    reason: 'edge_cycle' | 'max_depth',
  ): Promise<void> {
    this.eventSeq += 1;
    const alert: BusEventEnvelope = {
      id: `evt-${this.eventSeq}`,
      type: 'bus.cycle_broken',
      priority: 'P0',
      sourceComponentId: 'bus.ring0',
      sourceKind: 'bus.kernel',
      scope: structuredClone(origin.scope),
      occurredAt: this.nowIso(),
      payload: {
        reason,
        edge,
        originEventType: origin.type,
        originComponentId: origin.sourceComponentId,
        causationDepth: origin.causationDepth,
      },
      correlationId: origin.correlationId,
      causationId: origin.id,
      causationDepth: origin.causationDepth,
      visitedEdges: [...origin.visitedEdges],
    };

    for (const sub of this.subs.values()) {
      if (matchesPredicate(sub.rule.predicate, alert)) {
        await sub.rule.handler(structuredClone(alert));
      }
    }
  }
}
