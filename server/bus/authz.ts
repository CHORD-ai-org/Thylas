/// <reference types="node" />
/**
 * Ring 0 Authorization Engine (Line 1 · W3).
 *
 * Enforces:
 * - Real-time `Self ∩ Workspace ∩ Project` three-way grant intersection for coworkers
 * - Strict anti-escalation for `aggregate_wiring`: `AggregateEnvelope ∩ TriggeringActor`
 * - Zero-Leak discovery filtering (invisible targets never appear in `discover`/`describe`)
 */
import {
  actorKey,
  matchesTargetPattern,
  scopeContains,
  type Actor,
  type EffectiveGrants,
  type GrantRule,
} from '../../src/lib/bus.ts';
import type { CommandSummary, ComponentCard, ComponentScope } from '../../src/lib/component.ts';

export type GrantResolver = {
  getSelfGrants?: (coworkerId: string) => GrantRule[];
  getWorkspaceGrants?: (workspaceId: string, coworkerId: string) => GrantRule[];
  getProjectGrants?: (workspaceId: string, projectId: string, coworkerId: string) => GrantRule[];
  getAggregateGrantEnvelope?: (aggregateId: string) => GrantRule[];
  getActorById?: (kind: 'human' | 'coworker' | 'system', id: string) => Actor | null;
  checkBudget?: (actor: Actor, card: ComponentCard, cmd: CommandSummary) => { ok: true } | { ok: false; message: string };
};

function ruleMatchesAction(rule: GrantRule, action: string, mode?: CommandSummary['mode']): boolean {
  if (rule.allow.includes('*')) return true;
  if (rule.allow.includes(action)) return true;
  if (mode && rule.allow.includes(mode)) return true;
  return false;
}

function ruleMatchesTarget(rule: GrantRule, card: ComponentCard): boolean {
  if (!scopeContains(rule.scope, card.scope)) return false;
  return matchesTargetPattern(rule.target, card.id, card.kind);
}

function allowsByRules(
  rules: readonly GrantRule[],
  card: ComponentCard,
  action: string,
  mode?: CommandSummary['mode'],
): boolean {
  return rules.some((rule) => ruleMatchesTarget(rule, card) && ruleMatchesAction(rule, action, mode));
}

function anyRuleAllowsCard(rules: readonly GrantRule[], card: ComponentCard): boolean {
  return rules.some((rule) => ruleMatchesTarget(rule, card) && rule.allow.length > 0);
}

/**
 * Resolves the active rule sets whose intersection forms the caller's authority.
 * Every rule set in the returned array MUST independently allow the requested action.
 */
export function resolveAuthorityLayers(
  actor: Actor,
  targetScope: ComponentScope,
  resolver: GrantResolver,
): GrantRule[][] {
  if (actor.kind === 'system') {
    return [[{ target: '*', allow: ['*'], scope: { kind: 'global' } }]];
  }

  if (actor.kind === 'human') {
    if (actor.role === 'owner' || actor.role === 'editor') {
      return [[{ target: '*', allow: ['*'], scope: { kind: 'global' } }]];
    }
    return [[{ target: '*', allow: ['read', 'snapshot', 'propose'], scope: { kind: 'global' } }]];
  }

  if (actor.kind === 'coworker') {
    const selfRules = resolver.getSelfGrants ? resolver.getSelfGrants(actor.coworkerId) : [];
    const layers: GrantRule[][] = [selfRules];

    if (
      targetScope.kind === 'workspace' ||
      targetScope.kind === 'project' ||
      targetScope.kind === 'thread'
    ) {
      if (resolver.getWorkspaceGrants) {
        layers.push(resolver.getWorkspaceGrants(targetScope.workspaceId, actor.coworkerId));
      }
    }

    if (targetScope.kind === 'project' && resolver.getProjectGrants) {
      layers.push(resolver.getProjectGrants(targetScope.workspaceId, targetScope.projectId, actor.coworkerId));
    }

    return layers;
  }

  // aggregate_wiring: NEVER escalate beyond AggregateManifest ∩ TriggeringActor
  const aggRules = resolver.getAggregateGrantEnvelope
    ? resolver.getAggregateGrantEnvelope(actor.aggregateId)
    : [];
  const triggeringActor = resolver.getActorById
    ? resolver.getActorById(actor.triggeredBy.kind, actor.triggeredBy.id)
    : actor.triggeredBy.kind === 'human'
      ? { kind: 'human' as const, userId: actor.triggeredBy.id, role: 'viewer' as const }
      : actor.triggeredBy.kind === 'coworker'
        ? { kind: 'coworker' as const, coworkerId: actor.triggeredBy.id, runId: 'wiring' }
        : { kind: 'system' as const, service: actor.triggeredBy.id };

  if (!triggeringActor) {
    return [[], aggRules];
  }
  const triggerLayers = resolveAuthorityLayers(triggeringActor, targetScope, resolver);
  return [aggRules, ...triggerLayers];
}

export function canDiscoverCard(actor: Actor, card: ComponentCard, resolver: GrantResolver): boolean {
  const layers = resolveAuthorityLayers(actor, card.scope, resolver);
  return layers.every((layer) => anyRuleAllowsCard(layer, card));
}

export function canSnapshotCard(actor: Actor, card: ComponentCard, resolver: GrantResolver): boolean {
  const layers = resolveAuthorityLayers(actor, card.scope, resolver);
  return layers.every((layer) => allowsByRules(layer, card, 'snapshot', 'read'));
}

export function canInvokeCommand(
  actor: Actor,
  card: ComponentCard,
  cmd: CommandSummary,
  resolver: GrantResolver,
): boolean {
  const layers = resolveAuthorityLayers(actor, card.scope, resolver);
  return layers.every((layer) => allowsByRules(layer, card, cmd.id, cmd.mode));
}

export function buildEffectiveGrantsSnapshot(
  actor: Actor,
  targetScope: ComponentScope,
  resolver: GrantResolver,
  nowIso: string,
): EffectiveGrants {
  const layers = resolveAuthorityLayers(actor, targetScope, resolver);
  // Expose the tightest summary layer for diagnostics/inspection
  const rules = layers.reduce<GrantRule[]>((acc, layer, idx) => (idx === 0 || layer.length < acc.length ? layer : acc), []);
  return {
    actorKey: actorKey(actor),
    rules: structuredClone(rules),
    computedAt: nowIso,
  };
}
