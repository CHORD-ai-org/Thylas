/// <reference types="node" />
/**
 * Ring 0 Governance Policy Engine & ScopedLease Store (Line 1 · W3).
 *
 * Replaces static "always prompt human" gates with a deterministic 4-mode policy:
 * `AUTO_PASS` · `OPTIMISTIC_UNDO` · `DEFERRED_REVIEW` · `HARD_GATE`
 *
 * Ring 0 Non-Overridable Invariants:
 * 1. Coworkers may NEVER self-mutate their own authority, grants, policy, or budget
 *    (always forced to `HARD_GATE`, `ring0Enforced: true`).
 * 2. Policy overrides and ScopedLeases cannot bypass AuthZ denial.
 * 3. `cost === 'high'` escalates one tier toward `HARD_GATE`.
 */
import {
  actorKey,
  scopeContains,
  type Actor,
  type GovernanceDecision,
  type GovernanceMode,
  type PolicyProfile,
  type ScopedLease,
} from '../../src/lib/bus.ts';
import type { CommandSummary, ComponentCard } from '../../src/lib/component.ts';

const APPEND_ONLY_LOCAL_EXEMPTIONS = new Set<string>(['thread.capture_snapshot']);

/** Commands that modify actor authority/policy/audit and trigger Ring 0 self-mutation guard. */
const AUTHORITY_MUTATION_KEYWORDS = [
  'grant',
  'capability',
  'policy',
  'permission',
  'quota',
  'budget',
  'audit',
  'role',
];

function isSelfAuthorityMutation(actor: Actor, card: ComponentCard, cmd: CommandSummary, args: Record<string, unknown>): boolean {
  if (actor.kind !== 'coworker') return false;
  if (cmd.mode !== 'mutate') return false;

  const isAuthTarget =
    card.kind.includes('coworker-registry') ||
    card.kind.includes('governance') ||
    card.kind.includes('policy') ||
    card.kind.includes('audit') ||
    AUTHORITY_MUTATION_KEYWORDS.some((kw) => cmd.id.toLowerCase().includes(kw));

  if (!isAuthTarget) return false;

  const targetActor =
    typeof args.coworkerId === 'string'
      ? args.coworkerId
      : typeof args.actorId === 'string'
        ? args.actorId
        : typeof args.targetCoworkerId === 'string'
          ? args.targetCoworkerId
          : undefined;

  // If no target actor is specified on an authority-mutating command, assume self-affecting conservatively
  return targetActor === undefined || targetActor === actor.coworkerId;
}

function escalateOneTier(mode: GovernanceMode): GovernanceMode {
  switch (mode) {
    case 'AUTO_PASS':
      return 'OPTIMISTIC_UNDO';
    case 'OPTIMISTIC_UNDO':
      return 'DEFERRED_REVIEW';
    case 'DEFERRED_REVIEW':
      return 'HARD_GATE';
    case 'HARD_GATE':
    case 'DENY':
      return mode;
  }
}

export class ScopedLeaseStore {
  private readonly leases = new Map<string, ScopedLease>();
  private seq = 0;

  create(params: {
    grantedByUserId: string;
    spec: Omit<ScopedLease, 'id' | 'grantedByUserId' | 'usedCount' | 'revokedAt'>;
  }): ScopedLease {
    this.seq += 1;
    const lease: ScopedLease = {
      ...structuredClone(params.spec),
      id: `lease-${this.seq}`,
      grantedByUserId: params.grantedByUserId,
      usedCount: 0,
    };
    this.leases.set(lease.id, lease);
    return structuredClone(lease);
  }

  findActiveMatch(
    actor: Actor,
    card: ComponentCard,
    commandId: string,
    nowMs = Date.now(),
  ): ScopedLease | null {
    const key = actorKey(actor);
    for (const lease of this.leases.values()) {
      if (lease.revokedAt) continue;
      if (lease.actorId !== key && lease.actorId !== (actor.kind === 'coworker' ? actor.coworkerId : '')) {
        continue;
      }
      const expMs = Date.parse(lease.expiresAt);
      if (!Number.isFinite(expMs) || nowMs >= expMs) continue;
      if (lease.maxUses !== undefined && lease.usedCount >= lease.maxUses) continue;
      if (!scopeContains(lease.scope, card.scope)) continue;
      if (lease.targetFilter.componentId && lease.targetFilter.componentId !== card.id) continue;
      if (lease.targetFilter.componentKind && lease.targetFilter.componentKind !== card.kind) continue;
      if (!lease.commandIds.includes('*') && !lease.commandIds.includes(commandId)) continue;
      return lease;
    }
    return null;
  }

  consume(leaseId: string): ScopedLease | null {
    const lease = this.leases.get(leaseId);
    if (!lease) return null;
    lease.usedCount += 1;
    return structuredClone(lease);
  }

  revoke(leaseId: string, revokedAt: string): boolean {
    const lease = this.leases.get(leaseId);
    if (!lease || lease.revokedAt) return false;
    lease.revokedAt = revokedAt;
    return true;
  }

  list(): ScopedLease[] {
    return [...this.leases.values()].map((l) => structuredClone(l));
  }
}

export function evaluateGovernance(params: {
  actor: Actor;
  card: ComponentCard;
  cmd: CommandSummary;
  args: Record<string, unknown>;
  profile: PolicyProfile;
  leaseStore: ScopedLeaseStore;
  nowMs?: number;
}): GovernanceDecision {
  const { actor, card, cmd, args, profile, leaseStore } = params;
  const nowMs = params.nowMs ?? Date.now();

  // Ring 0 Non-Overridable Invariant #1: No self-mutation of authority
  if (isSelfAuthorityMutation(actor, card, cmd, args)) {
    return {
      mode: 'HARD_GATE',
      reason: 'Ring 0 invariant: coworker cannot self-mutate its own authority, policy, or budget',
      matchedRule: 'ring0.no_self_authority_mutation',
      ring0Enforced: true,
    };
  }

  // Read-only commands always pass cleanly
  if (cmd.effect.mutation === 'none' && cmd.mode === 'read') {
    return {
      mode: 'AUTO_PASS',
      reason: 'Read-only command with zero state mutation',
      matchedRule: 'effect.read_only',
      ring0Enforced: false,
    };
  }

  // System maintenance tasks and explicit human UI interactions pass directly
  if (actor.kind === 'system') {
    return {
      mode: 'AUTO_PASS',
      reason: 'Host system maintenance invocation',
      matchedRule: 'actor.system',
      ring0Enforced: false,
    };
  }
  if (actor.kind === 'human') {
    return {
      mode: 'AUTO_PASS',
      reason: 'Direct human-initiated command',
      matchedRule: 'actor.human_direct',
      ring0Enforced: false,
    };
  }

  // Check active ScopedLease before hitting HARD_GATE / DEFERRED_REVIEW
  const activeLease = leaseStore.findActiveMatch(actor, card, cmd.id, nowMs);
  if (activeLease) {
    return {
      mode: 'AUTO_PASS',
      reason: `Matched active ScopedLease "${activeLease.id}"`,
      matchedRule: 'lease.matched',
      ring0Enforced: false,
      leaseIdUsed: activeLease.id,
    };
  }

  // Append-only local audit snapshots are exempt from deferred review
  if (
    cmd.effect.mutation === 'local' &&
    cmd.effect.reversibility === 'irreversible' &&
    APPEND_ONLY_LOCAL_EXEMPTIONS.has(cmd.id)
  ) {
    return {
      mode: 'AUTO_PASS',
      reason: 'Append-only local snapshot record exemption',
      matchedRule: 'exempt.append_only_snapshot',
      ring0Enforced: false,
    };
  }

  // Explicit proposal commands always go to non-blocking review queue
  if (cmd.mode === 'propose') {
    return {
      mode: 'DEFERRED_REVIEW',
      reason: 'Proposal command stages draft without mutating shared truth',
      matchedRule: 'mode.propose',
      ring0Enforced: false,
    };
  }

  // 4x3 deterministic matrix (03-bus-spec §4.2)
  const { mutation, reversibility, cost } = cmd.effect;
  let mode: GovernanceMode;
  let matchedRule: string;

  if (mutation === 'local') {
    if (reversibility === 'irreversible') {
      mode = 'DEFERRED_REVIEW';
      matchedRule = 'matrix.local.irreversible';
    } else {
      mode = 'OPTIMISTIC_UNDO';
      matchedRule = `matrix.local.${reversibility}`;
    }
  } else if (mutation === 'shared') {
    if (reversibility === 'reversible') {
      mode = profile === 'conservative' ? 'DEFERRED_REVIEW' : 'OPTIMISTIC_UNDO';
      matchedRule = `matrix.shared.reversible.${profile}`;
    } else if (reversibility === 'compensatable') {
      mode = profile === 'autonomous' ? 'OPTIMISTIC_UNDO' : 'DEFERRED_REVIEW';
      matchedRule = `matrix.shared.compensatable.${profile}`;
    } else {
      mode = 'HARD_GATE';
      matchedRule = 'matrix.shared.irreversible';
    }
  } else {
    // mutation === 'external'
    if (reversibility === 'reversible') {
      mode = profile === 'autonomous' ? 'OPTIMISTIC_UNDO' : 'DEFERRED_REVIEW';
      matchedRule = `matrix.external.reversible.${profile}`;
    } else {
      mode = 'HARD_GATE';
      matchedRule = `matrix.external.${reversibility}`;
    }
  }

  // Cost escalation rule
  if (cost === 'high') {
    mode = escalateOneTier(mode);
    matchedRule = `${matchedRule}+high_cost`;
  }

  return {
    mode,
    reason: `Policy profile "${profile}" matched ${matchedRule}`,
    matchedRule,
    ring0Enforced: false,
  };
}
