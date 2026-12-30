/**
 * Unified canonical contract for Thylas Aggregates (Line 1 · Unit 3 · v1.0).
 * Pure shared contract depending ONLY on `./component.ts` and `./bus.ts`.
 */
import type {
  CommandDefinition,
  CommandMode,
  ComponentHealthState,
  ComponentScope,
  EffectProfile,
  ProjectionSlot,
} from './component.ts';
import type {
  Actor,
  ExecutionReceipt,
  GrantRule,
  PolicyProfile,
  SubscriptionPredicate,
} from './bus.ts';

export type SlotCardinality = 'one' | 'optional_one' | 'many';
export type SlotCriticality = 'required' | 'optional';
export type SlotOwnership = 'owned' | 'referenced';

export type MemberSlotSpec = {
  slot: string;
  summary: string;
  /** Allowed Component kinds or Aggregate template kinds (supports prefix wildcard like 'connector.*') */
  acceptedKinds: string[];
  cardinality: SlotCardinality;
  criticality: SlotCriticality;
  ownership: SlotOwnership;
};

export type BoundMember = {
  slot: string;
  targetId: string;
  targetType: 'component' | 'aggregate';
  targetKind: string;
  ownership: SlotOwnership;
  attachedAt: string;
};

/** Declarative deterministic Bus wiring rule between member slots (zero arbitrary code). */
export type WiringRuleSpec = {
  id: string;
  summary: string;
  sourceSlot: string;
  predicate: Omit<SubscriptionPredicate, 'sourceComponentIds'>;
  coalesceWindowMs?: number;
  maxWakeupsPerMinute?: number;
  action:
    | {
        kind: 'invoke_member';
        targetSlot: string;
        commandId: string;
        /** Deterministic JSON-path mapping from BusEventEnvelope payload to command args */
        argTemplate: Record<string, string>;
      }
    | {
        kind: 'notify_steward';
        stewardSlot: string;
        intentSummary: string;
      };
};

export type FacadeStepSpec = {
  stepId: string;
  targetSlot: string;
  commandId: string;
  /** Maps facade args (`$args.foo`) & prior step outputs (`$steps.s1.bar`) into command args */
  argTemplate: Record<string, unknown>;
};

export type FacadeCommandSpec = {
  definition: CommandDefinition;
  steps: FacadeStepSpec[];
  rollbackOnFailure: boolean;
};

export type StewardSlotSpec = {
  slot: string;
  roleSummary: string;
  optional: true; // Phase 1 invariant: every Aggregate MUST work cleanly without a Steward
};

export type StewardBinding = {
  slot: string;
  coworkerId: string;
  boundAt: string;
};

export type CompositeProjectionRegion = {
  region: 'header' | 'main' | 'side' | 'drawer';
  slot: string;
  renderAs: ProjectionSlot;
  hideWhenEmpty: boolean;
};

export type CompositeProjectionSpec = {
  layoutKind: string;
  regions: CompositeProjectionRegion[];
};

export type AggregateHealthState =
  | 'active'
  | 'active_degraded_optional'
  | 'degraded'
  | 'paused'
  | 'disposed';

export type AggregateHealthReport = {
  aggregateId: string;
  state: AggregateHealthState;
  checkedAt: string;
  memberHealth: Array<{
    slot: string;
    targetId: string;
    criticality: SlotCriticality;
    state: ComponentHealthState | AggregateHealthState;
    reasonCode?: string;
  }>;
};

/** Static blueprint registered into the Host AggregateManager. */
export type AggregateTemplate = {
  readonly kind: string;
  readonly version: string;
  readonly summary: string;
  readonly allowedScopes: Array<ComponentScope['kind']>;
  readonly memberSlots: MemberSlotSpec[];
  readonly wiringRules: WiringRuleSpec[];
  readonly facadeCommands: FacadeCommandSpec[];
  readonly stewardSlots?: StewardSlotSpec[];
  readonly defaultPolicyOverride?: PolicyProfile;
  readonly projection?: CompositeProjectionSpec;
};

/** Live persisted state of an instantiated Aggregate. */
export type AggregateManifest = {
  id: string;
  templateKind: string;
  templateVersion: string;
  revision: string;
  scope: ComponentScope;
  lifecycleState: 'active' | 'paused' | 'archived' | 'disposed';
  members: BoundMember[];
  stewards: StewardBinding[];
  /** Upper-bound grants for aggregate_wiring (always intersected with triggering actor grants). */
  wiringGrantEnvelope: GrantRule[];
  policyOverride?: PolicyProfile;
  createdAt: string;
  updatedAt: string;
};

export type AggregateMutationResult =
  | { ok: true; revision: string; manifest: AggregateManifest }
  | {
      ok: false;
      kind:
        | 'not_found'
        | 'invalid_slot'
        | 'kind_mismatch'
        | 'cardinality_exceeded'
        | 'cycle_detected'
        | 'required_slot_protected'
        | 'policy_denied'
        | 'conflict';
      message: string;
    };

export interface AggregateManager {
  registerTemplate(template: AggregateTemplate): void;
  instantiate(params: {
    id: string;
    templateKind: string;
    scope: ComponentScope;
    initialMembers: Array<{ slot: string; targetId: string; targetType: 'component' | 'aggregate' }>;
    stewards?: Array<{ slot: string; coworkerId: string }>;
    wiringGrantEnvelope?: GrantRule[];
    policyOverride?: PolicyProfile;
    actor: Actor;
  }): Promise<AggregateMutationResult>;

  getManifest(aggregateId: string): Promise<AggregateManifest | null>;
  health(aggregateId: string): Promise<AggregateHealthReport>;

  /** In-place dynamic composition supporting Move UP / Move Down without migrating context. */
  attachMember(
    aggregateId: string,
    binding: { slot: string; targetId: string; targetType: 'component' | 'aggregate' },
    actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult>;

  detachMember(
    aggregateId: string,
    target: { slot: string; targetId: string },
    actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult>;

  /** Executes a declarative Facade Command strictly via ThylasBus (never bypassing Ring 0). */
  invokeFacade<T = unknown>(
    aggregateId: string,
    commandId: string,
    args: Record<string, unknown>,
    actor: Actor,
    meta: { idempotencyKey: string; traceId: string; correlationId: string },
  ): Promise<ExecutionReceipt<T>>;

  lifecycle(
    aggregateId: string,
    action: 'pause' | 'resume' | 'archive' | 'dispose',
    actor: Actor,
  ): Promise<AggregateMutationResult>;
}

/* -------------------------------------------------------------------------- */
/* Pure shared helpers                                                        */
/* -------------------------------------------------------------------------- */

const MUTATION_RANK: Record<EffectProfile['mutation'], number> = {
  none: 0,
  local: 1,
  shared: 2,
  external: 3,
};

const REVERSIBILITY_RISK_RANK: Record<EffectProfile['reversibility'], number> = {
  reversible: 0,
  compensatable: 1,
  irreversible: 2,
};

const IDEMPOTENCY_RISK_RANK: Record<EffectProfile['idempotency'], number> = {
  inherent: 0,
  keyed: 1,
  non_idempotent: 2,
};

const COST_RANK: Record<EffectProfile['cost'], number> = {
  free: 0,
  low: 1,
  medium: 2,
  high: 3,
};

/**
 * Worst-case conservative `EffectProfile` rollup across sequential facade steps.
 * Multi-step facades lacking distributed 2PC are NEVER allowed to claim atomic `reversible`;
 * when all mutating steps are reversible with `rollbackOnFailure`, the honest upper bound
 * is `compensatable`.
 */
export function rollupWorstCaseEffect(
  stepEffects: Array<{ mode: CommandMode; effect: EffectProfile }>,
  opts?: { multiStepRollback?: boolean },
): EffectProfile {
  if (stepEffects.length === 0) {
    return { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' };
  }

  let mutation: EffectProfile['mutation'] = 'none';
  let reversibility: EffectProfile['reversibility'] = 'reversible';
  let idempotency: EffectProfile['idempotency'] = 'inherent';
  let cost: EffectProfile['cost'] = 'free';
  let mutatingSteps = 0;

  for (const step of stepEffects) {
    const e = step.effect;
    if (e.mutation !== 'none') mutatingSteps += 1;
    if (MUTATION_RANK[e.mutation] > MUTATION_RANK[mutation]) mutation = e.mutation;
    if (REVERSIBILITY_RISK_RANK[e.reversibility] > REVERSIBILITY_RISK_RANK[reversibility]) {
      reversibility = e.reversibility;
    }
    if (IDEMPOTENCY_RISK_RANK[e.idempotency] > IDEMPOTENCY_RISK_RANK[idempotency]) {
      idempotency = e.idempotency;
    }
    if (COST_RANK[e.cost] > COST_RANK[cost]) cost = e.cost;
  }

  if (mutatingSteps > 1 && reversibility === 'reversible' && opts?.multiStepRollback !== false) {
    reversibility = 'compensatable';
  }

  return { mutation, reversibility, idempotency, cost };
}

/** Returns true when `declared` is at least as conservative as `required` on all 4 axes. */
export function isEffectAtLeastAsConservative(
  declared: EffectProfile,
  required: EffectProfile,
): boolean {
  return (
    MUTATION_RANK[declared.mutation] >= MUTATION_RANK[required.mutation] &&
    REVERSIBILITY_RISK_RANK[declared.reversibility] >= REVERSIBILITY_RISK_RANK[required.reversibility] &&
    IDEMPOTENCY_RISK_RANK[declared.idempotency] >= IDEMPOTENCY_RISK_RANK[required.idempotency] &&
    COST_RANK[declared.cost] >= COST_RANK[required.cost]
  );
}

/** Matches a slot's accepted kind patterns (`*`, prefix wildcard `connector.*`, or exact kind). */
export function matchesAcceptedKind(acceptedKinds: readonly string[], targetKind: string): boolean {
  for (const pattern of acceptedKinds) {
    if (pattern === '*') return true;
    if (pattern.endsWith('.*')) {
      const prefix = pattern.slice(0, -1);
      if (targetKind.startsWith(prefix)) return true;
    } else if (pattern === targetKind) {
      return true;
    }
  }
  return false;
}
