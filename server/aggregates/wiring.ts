/// <reference types="node" />
/**
 * Declarative Bus wiring compiler for Aggregates (Line 1 · W4).
 *
 * Translates `WiringRuleSpec` entries for bound slots into `bus.subscribe()`
 * subscriptions. Every triggered action goes strictly through `bus.invoke()`
 * as `actor.kind = 'aggregate_wiring'` (never bypassing Ring 0).
 */
import type {
  AggregateManifest,
  AggregateTemplate,
  WiringRuleSpec,
} from '../../src/lib/aggregate.ts';
import type { BusEventEnvelope } from '../../src/lib/bus.ts';
import type { ThylasBusRuntime } from '../bus/bus.ts';

export type StewardNotifier = (params: {
  aggregateId: string;
  stewardSlot: string;
  coworkerId: string;
  intentSummary: string;
  event: BusEventEnvelope;
}) => Promise<void> | void;

function resolvePath(root: unknown, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = root;
  for (const part of parts) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function mapEventArgs(template: Record<string, string>, event: BusEventEnvelope): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, expr] of Object.entries(template)) {
    if (expr.startsWith('$event.')) {
      out[k] = resolvePath(event, expr.slice('$event.'.length));
    } else if (expr.startsWith('$payload.')) {
      out[k] = resolvePath(event.payload, expr.slice('$payload.'.length));
    } else {
      out[k] = expr;
    }
  }
  return out;
}

export class AggregateWiringController {
  private readonly activeSubs = new Map<string, string[]>();
  private readonly bus: ThylasBusRuntime;
  private readonly onStewardNotify?: StewardNotifier;
  private seq = 0;

  constructor(bus: ThylasBusRuntime, onStewardNotify?: StewardNotifier) {
    this.bus = bus;
    this.onStewardNotify = onStewardNotify;
  }

  /** Rebuilds all active Bus subscriptions for an Aggregate manifest cleanly. */
  sync(manifest: AggregateManifest, template: AggregateTemplate): void {
    this.detachAll(manifest.id);
    if (manifest.lifecycleState !== 'active') return;

    const subIds: string[] = [];
    for (const rule of template.wiringRules) {
      const sourceIds = manifest.members
        .filter((m) => m.slot === rule.sourceSlot)
        .map((m) => m.targetId);
      if (sourceIds.length === 0) continue;

      if (rule.action.kind === 'invoke_member') {
        const targetMembers = manifest.members.filter((m) => m.slot === rule.action.kind && false);
        void targetMembers;
        const targetSlot = rule.action.targetSlot;
        const targets = manifest.members.filter((m) => m.slot === targetSlot);
        if (targets.length === 0) continue;
      } else {
        const stewardSlot = rule.action.stewardSlot;
        const boundSteward = manifest.stewards.find((s) => s.slot === stewardSlot);
        if (!boundSteward) continue;
      }

      const subId = `agg-wire:${manifest.id}:${rule.id}`;
      this.bus.subscribe(
        {
          id: subId,
          subscriberId: `agg:${manifest.id}`,
          subscriberKind: 'aggregate_wiring',
          predicate: {
            ...rule.predicate,
            sourceComponentIds: sourceIds,
          },
          ...(rule.coalesceWindowMs !== undefined ? { coalesceWindowMs: rule.coalesceWindowMs } : {}),
          ...(rule.maxWakeupsPerMinute !== undefined ? { maxWakeupsPerMinute: rule.maxWakeupsPerMinute } : {}),
          handler: async (event) => {
            await this.executeRule(rule, manifest, subId, event);
          },
        },
        {
          kind: 'aggregate_wiring',
          aggregateId: manifest.id,
          subscriptionId: subId,
          triggeredBy: { kind: 'system', id: 'event-router' },
        },
      );
      subIds.push(subId);
    }

    this.activeSubs.set(manifest.id, subIds);
  }

  detachAll(aggregateId: string): void {
    const existing = this.activeSubs.get(aggregateId);
    if (!existing) return;
    for (const subId of existing) {
      this.bus.unsubscribe(subId);
    }
    this.activeSubs.delete(aggregateId);
  }

  private async executeRule(
    rule: WiringRuleSpec,
    manifest: AggregateManifest,
    subId: string,
    event: BusEventEnvelope,
  ): Promise<void> {
    if (rule.action.kind === 'notify_steward') {
      const bound = manifest.stewards.find((s) => s.slot === rule.action.kind && false);
      void bound;
      const steward = manifest.stewards.find(
        (s) => s.slot === (rule.action as Extract<WiringRuleSpec['action'], { kind: 'notify_steward' }>).stewardSlot,
      );
      if (!steward) return;
      await this.onStewardNotify?.({
        aggregateId: manifest.id,
        stewardSlot: steward.slot,
        coworkerId: steward.coworkerId,
        intentSummary: rule.action.intentSummary,
        event,
      });
      return;
    }

    const targets = manifest.members.filter(
      (m) => m.slot === (rule.action as Extract<WiringRuleSpec['action'], { kind: 'invoke_member' }>).targetSlot,
    );
    const args = mapEventArgs(rule.action.argTemplate, event);
    for (const target of targets) {
      this.seq += 1;
      await this.bus.invoke({
        actor: {
          kind: 'aggregate_wiring',
          aggregateId: manifest.id,
          subscriptionId: subId,
          triggeredBy: { kind: 'system', id: 'event-router' },
        },
        targetId: target.targetId,
        commandId: rule.action.commandId,
        args,
        idempotencyKey: `wire:${subId}:${event.id}:${target.targetId}`,
        traceId: `wire-trace-${this.seq}`,
        correlationId: event.correlationId,
        causationId: event.id,
        causationDepth: event.causationDepth + 1,
        visitedEdges: event.visitedEdges,
      });
    }
  }
}
