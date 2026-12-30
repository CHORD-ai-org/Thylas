/// <reference types="node" />
/**
 * AggregateManager — Template Registry, DAG Cycle Guard, In-Place Move UP / Down,
 * Owned vs Referenced Lifecycle Safety, and Bus Facade/Wiring Host (Line 1 · W4).
 */
import {
  matchesAcceptedKind,
  type AggregateHealthReport,
  type AggregateManager,
  type AggregateManifest,
  type AggregateMutationResult,
  type AggregateTemplate,
  type BoundMember,
} from '../../src/lib/aggregate.ts';
import type { Actor, ExecutionReceipt, GrantRule, PolicyProfile } from '../../src/lib/bus.ts';
import type { ComponentScope } from '../../src/lib/component.ts';
import type { ThylasBusRuntime } from '../bus/bus.ts';
import type { ComponentRegistry } from '../components/registry.ts';
import { executeFacadeCommand, validateFacadeEffects } from './facade.ts';
import { computeAggregateHealth } from './health.ts';
import { AggregateWiringController, type StewardNotifier } from './wiring.ts';

export type AggregateManagerOptions = {
  registry: ComponentRegistry;
  bus: ThylasBusRuntime;
  nowIso?: () => string;
  onStewardNotify?: StewardNotifier;
};

export type AggregateManagerRuntime = AggregateManager & {
  getAggregateGrantEnvelope(aggregateId: string): GrantRule[];
  getTemplate(kind: string): AggregateTemplate | undefined;
  listManifests(): AggregateManifest[];
};

export function createAggregateManager(options: AggregateManagerOptions): AggregateManagerRuntime {
  const { registry, bus } = options;
  const nowIso = options.nowIso ?? (() => new Date().toISOString());

  const templates = new Map<string, AggregateTemplate>();
  const manifests = new Map<string, AggregateManifest>();
  const revCounters = new Map<string, number>();
  const wiring = new AggregateWiringController(bus, options.onStewardNotify);

  function nextRev(id: string): string {
    const next = (revCounters.get(id) ?? 0) + 1;
    revCounters.set(id, next);
    return `v${next}`;
  }

  /** Detects whether adding `childAggId` under `parentAggId` creates a cycle in the DAG. */
  function wouldCreateCycle(parentAggId: string, childAggId: string): boolean {
    if (parentAggId === childAggId) return true;
    const visited = new Set<string>();
    const stack = [childAggId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === parentAggId) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const m = manifests.get(cur);
      if (!m) continue;
      for (const member of m.members) {
        if (member.targetType === 'aggregate') {
          stack.push(member.targetId);
        }
      }
    }
    return false;
  }

  function resolveTargetKind(targetId: string, targetType: 'component' | 'aggregate'): string | null {
    if (targetType === 'component') {
      const comp = registry.get(targetId);
      return comp ? comp.kind : null;
    }
    const agg = manifests.get(targetId);
    return agg ? agg.templateKind : null;
  }

  function registerTemplate(template: AggregateTemplate): void {
    if (templates.has(template.kind)) {
      throw new Error(`AggregateManager: duplicate template kind "${template.kind}"`);
    }
    // Static conservative EffectProfile validation for every Facade command
    validateFacadeEffects(template, registry);
    templates.set(template.kind, template);
  }

  async function instantiate(params: {
    id: string;
    templateKind: string;
    scope: ComponentScope;
    initialMembers: Array<{ slot: string; targetId: string; targetType: 'component' | 'aggregate' }>;
    stewards?: Array<{ slot: string; coworkerId: string }>;
    wiringGrantEnvelope?: GrantRule[];
    policyOverride?: PolicyProfile;
    actor: Actor;
  }): Promise<AggregateMutationResult> {
    const template = templates.get(params.templateKind);
    if (!template) {
      return { ok: false, kind: 'not_found', message: `Unknown aggregate template "${params.templateKind}"` };
    }
    if (manifests.has(params.id)) {
      return { ok: false, kind: 'conflict', message: `Aggregate "${params.id}" already exists` };
    }
    if (!template.allowedScopes.includes(params.scope.kind)) {
      return {
        ok: false,
        kind: 'invalid_slot',
        message: `Scope kind "${params.scope.kind}" is not allowed for template "${template.kind}"`,
      };
    }

    const slotMap = new Map(template.memberSlots.map((s) => [s.slot, s]));
    const boundMembers: BoundMember[] = [];
    const countBySlot = new Map<string, number>();
    const now = nowIso();

    for (const entry of params.initialMembers) {
      const spec = slotMap.get(entry.slot);
      if (!spec) {
        return { ok: false, kind: 'invalid_slot', message: `Unknown slot "${entry.slot}" on "${template.kind}"` };
      }
      const targetKind = resolveTargetKind(entry.targetId, entry.targetType);
      if (!targetKind) {
        return {
          ok: false,
          kind: 'not_found',
          message: `Target ${entry.targetType} "${entry.targetId}" does not exist`,
        };
      }
      if (!matchesAcceptedKind(spec.acceptedKinds, targetKind)) {
        return {
          ok: false,
          kind: 'kind_mismatch',
          message: `Slot "${entry.slot}" rejects kind "${targetKind}"`,
        };
      }
      if (entry.targetType === 'aggregate' && wouldCreateCycle(params.id, entry.targetId)) {
        return {
          ok: false,
          kind: 'cycle_detected',
          message: `Attaching aggregate "${entry.targetId}" into "${params.id}" would create a cycle`,
        };
      }
      const prevCount = countBySlot.get(entry.slot) ?? 0;
      if ((spec.cardinality === 'one' || spec.cardinality === 'optional_one') && prevCount >= 1) {
        return {
          ok: false,
          kind: 'cardinality_exceeded',
          message: `Slot "${entry.slot}" allows at most 1 member`,
        };
      }
      countBySlot.set(entry.slot, prevCount + 1);
      boundMembers.push({
        slot: entry.slot,
        targetId: entry.targetId,
        targetType: entry.targetType,
        targetKind,
        ownership: spec.ownership,
        attachedAt: now,
      });
    }

    // Ensure all required slots are bound
    for (const spec of template.memberSlots) {
      if (spec.criticality === 'required' && (countBySlot.get(spec.slot) ?? 0) < 1) {
        return {
          ok: false,
          kind: 'invalid_slot',
          message: `Required slot "${spec.slot}" must be bound when instantiating "${template.kind}"`,
        };
      }
    }

    const rev = nextRev(params.id);
    const manifest: AggregateManifest = {
      id: params.id,
      templateKind: template.kind,
      templateVersion: template.version,
      revision: rev,
      scope: structuredClone(params.scope),
      lifecycleState: 'active',
      members: boundMembers,
      stewards: (params.stewards ?? []).map((s) => ({ ...s, boundAt: now })),
      wiringGrantEnvelope: structuredClone(params.wiringGrantEnvelope ?? []),
      policyOverride: params.policyOverride ?? template.defaultPolicyOverride,
      createdAt: now,
      updatedAt: now,
    };

    manifests.set(params.id, manifest);
    wiring.sync(manifest, template);

    return { ok: true, revision: rev, manifest: structuredClone(manifest) };
  }

  async function getManifest(aggregateId: string): Promise<AggregateManifest | null> {
    const m = manifests.get(aggregateId);
    return m ? structuredClone(m) : null;
  }

  async function health(aggregateId: string): Promise<AggregateHealthReport> {
    const m = manifests.get(aggregateId);
    if (!m) {
      return { aggregateId, state: 'disposed', checkedAt: nowIso(), memberHealth: [] };
    }
    const template = templates.get(m.templateKind)!;
    return computeAggregateHealth({
      manifest: m,
      template,
      checkedAt: nowIso(),
      getComponentHealth: async (id) => {
        const comp = registry.get(id);
        return comp ? comp.health() : null;
      },
      getChildAggregateHealth: async (id) => {
        return manifests.has(id) ? health(id) : null;
      },
    });
  }

  async function attachMember(
    aggregateId: string,
    binding: { slot: string; targetId: string; targetType: 'component' | 'aggregate' },
    _actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult> {
    const manifest = manifests.get(aggregateId);
    if (!manifest) return { ok: false, kind: 'not_found', message: `Aggregate "${aggregateId}" not found` };
    if (expectedRevision !== undefined && manifest.revision !== expectedRevision) {
      return {
        ok: false,
        kind: 'conflict',
        message: `Expected revision "${expectedRevision}", current is "${manifest.revision}"`,
      };
    }
    const template = templates.get(manifest.templateKind)!;
    const spec = template.memberSlots.find((s) => s.slot === binding.slot);
    if (!spec) {
      return { ok: false, kind: 'invalid_slot', message: `Unknown slot "${binding.slot}"` };
    }
    const targetKind = resolveTargetKind(binding.targetId, binding.targetType);
    if (!targetKind) {
      return { ok: false, kind: 'not_found', message: `Target "${binding.targetId}" does not exist` };
    }
    if (!matchesAcceptedKind(spec.acceptedKinds, targetKind)) {
      return { ok: false, kind: 'kind_mismatch', message: `Slot "${binding.slot}" rejects kind "${targetKind}"` };
    }
    if (binding.targetType === 'aggregate' && wouldCreateCycle(aggregateId, binding.targetId)) {
      return {
        ok: false,
        kind: 'cycle_detected',
        message: `Attaching aggregate "${binding.targetId}" into "${aggregateId}" would create a cycle`,
      };
    }
    const currentInSlot = manifest.members.filter((m) => m.slot === binding.slot);
    if (
      (spec.cardinality === 'one' || spec.cardinality === 'optional_one') &&
      currentInSlot.length >= 1
    ) {
      return { ok: false, kind: 'cardinality_exceeded', message: `Slot "${binding.slot}" is already occupied` };
    }
    if (currentInSlot.some((m) => m.targetId === binding.targetId)) {
      return { ok: false, kind: 'conflict', message: `Target "${binding.targetId}" is already bound in "${binding.slot}"` };
    }

    const now = nowIso();
    const rev = nextRev(aggregateId);
    manifest.members.push({
      slot: binding.slot,
      targetId: binding.targetId,
      targetType: binding.targetType,
      targetKind,
      ownership: spec.ownership,
      attachedAt: now,
    });
    manifest.revision = rev;
    manifest.updatedAt = now;

    // Dynamically activate wiring rules that depend on the newly attached slot
    wiring.sync(manifest, template);

    await bus.eventRouter.publish({
      type: 'aggregate.member_attached',
      priority: 'P1',
      sourceComponentId: aggregateId,
      sourceKind: template.kind,
      scope: manifest.scope,
      payload: { aggregateId, slot: binding.slot, targetId: binding.targetId, targetKind, revision: rev },
      correlationId: `attach-${aggregateId}-${rev}`,
      causationId: `attach-${aggregateId}-${rev}`,
      causationDepth: 1,
      visitedEdges: [],
    });

    return { ok: true, revision: rev, manifest: structuredClone(manifest) };
  }

  async function detachMember(
    aggregateId: string,
    target: { slot: string; targetId: string },
    _actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult> {
    const manifest = manifests.get(aggregateId);
    if (!manifest) return { ok: false, kind: 'not_found', message: `Aggregate "${aggregateId}" not found` };
    if (expectedRevision !== undefined && manifest.revision !== expectedRevision) {
      return {
        ok: false,
        kind: 'conflict',
        message: `Expected revision "${expectedRevision}", current is "${manifest.revision}"`,
      };
    }
    const template = templates.get(manifest.templateKind)!;
    const spec = template.memberSlots.find((s) => s.slot === target.slot);
    if (!spec) return { ok: false, kind: 'invalid_slot', message: `Unknown slot "${target.slot}"` };
    if (spec.criticality === 'required') {
      return {
        ok: false,
        kind: 'required_slot_protected',
        message: `Cannot detach required slot "${target.slot}" while aggregate is active`,
      };
    }

    const idx = manifest.members.findIndex(
      (m) => m.slot === target.slot && m.targetId === target.targetId,
    );
    if (idx === -1) {
      return {
        ok: false,
        kind: 'not_found',
        message: `Member "${target.targetId}" not bound in slot "${target.slot}"`,
      };
    }

    const [removed] = manifest.members.splice(idx, 1);
    const now = nowIso();
    const rev = nextRev(aggregateId);
    manifest.revision = rev;
    manifest.updatedAt = now;

    // Cleanly unsubscribe any wiring rules tied to the detached member
    wiring.sync(manifest, template);

    // Owned members are archived (never silently hard-deleted); referenced members stay intact
    if (removed?.ownership === 'owned') {
      if (removed.targetType === 'component') {
        await registry.get(removed.targetId)?.lifecycle('archive');
      } else {
        await lifecycle(removed.targetId, 'archive', _actor);
      }
    }

    await bus.eventRouter.publish({
      type: 'aggregate.member_detached',
      priority: 'P1',
      sourceComponentId: aggregateId,
      sourceKind: template.kind,
      scope: manifest.scope,
      payload: { aggregateId, slot: target.slot, targetId: target.targetId, revision: rev },
      correlationId: `detach-${aggregateId}-${rev}`,
      causationId: `detach-${aggregateId}-${rev}`,
      causationDepth: 1,
      visitedEdges: [],
    });

    return { ok: true, revision: rev, manifest: structuredClone(manifest) };
  }

  async function invokeFacade<T = unknown>(
    aggregateId: string,
    commandId: string,
    args: Record<string, unknown>,
    actor: Actor,
    meta: { idempotencyKey: string; traceId: string; correlationId: string },
  ): Promise<ExecutionReceipt<T>> {
    const manifest = manifests.get(aggregateId);
    if (!manifest) {
      return {
        status: 'failed',
        traceId: meta.traceId,
        governance: {
          mode: 'DENY',
          reason: `Aggregate "${aggregateId}" not found`,
          matchedRule: 'aggregate.missing',
          ring0Enforced: true,
        },
        error: { kind: 'not_found', message: `Aggregate "${aggregateId}" not found`, retryable: false },
      };
    }
    const template = templates.get(manifest.templateKind)!;
    const facade = template.facadeCommands.find((f) => f.definition.id === commandId);
    if (!facade) {
      return {
        status: 'failed',
        traceId: meta.traceId,
        governance: {
          mode: 'DENY',
          reason: `Facade command "${commandId}" not found on "${template.kind}"`,
          matchedRule: 'aggregate.facade_missing',
          ring0Enforced: true,
        },
        error: { kind: 'not_found', message: `Facade "${commandId}" not found`, retryable: false },
      };
    }

    return executeFacadeCommand<T>({ manifest, facade, args, actor, meta, bus });
  }

  async function lifecycle(
    aggregateId: string,
    action: 'pause' | 'resume' | 'archive' | 'dispose',
    actor: Actor,
  ): Promise<AggregateMutationResult> {
    const manifest = manifests.get(aggregateId);
    if (!manifest) return { ok: false, kind: 'not_found', message: `Aggregate "${aggregateId}" not found` };
    const template = templates.get(manifest.templateKind)!;

    const nextState: AggregateManifest['lifecycleState'] =
      action === 'pause'
        ? 'paused'
        : action === 'resume'
          ? 'active'
          : action === 'archive'
            ? 'archived'
            : 'disposed';

    manifest.lifecycleState = nextState;
    manifest.revision = nextRev(aggregateId);
    manifest.updatedAt = nowIso();

    // Sync or detach wiring rules
    if (nextState === 'active') {
      wiring.sync(manifest, template);
    } else {
      wiring.detachAll(aggregateId);
    }

    // Owned vs Referenced safety: ONLY cascade lifecycle transitions to `owned` members!
    for (const member of manifest.members) {
      if (member.ownership !== 'owned') continue;
      if (member.targetType === 'component') {
        await registry.get(member.targetId)?.lifecycle(action);
      } else {
        await lifecycle(member.targetId, action, actor);
      }
    }

    return { ok: true, revision: manifest.revision, manifest: structuredClone(manifest) };
  }

  return {
    registerTemplate,
    instantiate,
    getManifest,
    health,
    attachMember,
    detachMember,
    invokeFacade,
    lifecycle,
    getAggregateGrantEnvelope: (aggregateId) => structuredClone(manifests.get(aggregateId)?.wiringGrantEnvelope ?? []),
    getTemplate: (kind) => templates.get(kind),
    listManifests: () => [...manifests.values()].map((m) => structuredClone(m)),
  };
}
