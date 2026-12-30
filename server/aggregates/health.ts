/// <reference types="node" />
/**
 * Composite health rollup for Aggregates (Line 1 · W4).
 *
 * - Required member degraded/unavailable → Aggregate `degraded`
 * - Only optional member(s) degraded/unavailable → Aggregate `active_degraded_optional`
 * - All active → Aggregate `active`
 */
import type {
  AggregateHealthReport,
  AggregateHealthState,
  AggregateManifest,
  AggregateTemplate,
} from '../../src/lib/aggregate.ts';
import type { ComponentHealthReport, ComponentHealthState } from '../../src/lib/component.ts';

export async function computeAggregateHealth(params: {
  manifest: AggregateManifest;
  template: AggregateTemplate;
  getComponentHealth: (id: string) => Promise<ComponentHealthReport | null>;
  getChildAggregateHealth: (id: string) => Promise<AggregateHealthReport | null>;
  checkedAt: string;
}): Promise<AggregateHealthReport> {
  const { manifest, template, checkedAt } = params;

  if (manifest.lifecycleState === 'paused') {
    return { aggregateId: manifest.id, state: 'paused', checkedAt, memberHealth: [] };
  }
  if (manifest.lifecycleState === 'disposed') {
    return { aggregateId: manifest.id, state: 'disposed', checkedAt, memberHealth: [] };
  }

  const slotCriticality = new Map(template.memberSlots.map((s) => [s.slot, s.criticality] as const));
  const memberHealth: AggregateHealthReport['memberHealth'] = [];
  let requiredDegraded = false;
  let optionalDegraded = false;

  for (const member of manifest.members) {
    const criticality = slotCriticality.get(member.slot) ?? 'optional';
    let state: ComponentHealthState | AggregateHealthState = 'unavailable';
    let reasonCode: string | undefined;

    if (member.targetType === 'component') {
      const rep = await params.getComponentHealth(member.targetId);
      if (rep) {
        state = rep.state;
        reasonCode = rep.reasonCode;
      } else {
        reasonCode = 'member_missing';
      }
    } else {
      const rep = await params.getChildAggregateHealth(member.targetId);
      if (rep) {
        state = rep.state;
      } else {
        reasonCode = 'child_aggregate_missing';
      }
    }

    memberHealth.push({
      slot: member.slot,
      targetId: member.targetId,
      criticality,
      state,
      ...(reasonCode ? { reasonCode } : {}),
    });

    if (state !== 'active') {
      if (criticality === 'required') requiredDegraded = true;
      else optionalDegraded = true;
    }
  }

  const overallState: AggregateHealthState = requiredDegraded
    ? 'degraded'
    : optionalDegraded
      ? 'active_degraded_optional'
      : 'active';

  return {
    aggregateId: manifest.id,
    state: overallState,
    checkedAt,
    memberHealth,
  };
}
