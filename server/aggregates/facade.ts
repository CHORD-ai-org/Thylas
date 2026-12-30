/// <reference types="node" />
/**
 * Aggregate Facade executor & registration-time conservative effect validator (Line 1 · W4).
 *
 * - Every step runs strictly through `bus.invoke()` (never bypassing Ring 0).
 * - Static registration check rejects any facade whose declared `EffectProfile`
 *   is less conservative than the worst-case rollup of its steps.
 * - On step failure with `rollbackOnFailure: true`, executes best-effort reverse
 *   Saga rollbacks via `bus.undo()`, honestly reporting `partial_rollback` on conflicts.
 */
import {
  isEffectAtLeastAsConservative,
  rollupWorstCaseEffect,
  type AggregateManifest,
  type AggregateTemplate,
  type FacadeCommandSpec,
} from '../../src/lib/aggregate.ts';
import type { Actor, ExecutionReceipt } from '../../src/lib/bus.ts';
import type { CommandMode, EffectProfile } from '../../src/lib/component.ts';
import type { ThylasBusRuntime } from '../bus/bus.ts';
import type { ComponentRegistry } from '../components/registry.ts';

function resolveTemplateValue(
  value: unknown,
  args: Record<string, unknown>,
  stepOutputs: Record<string, unknown>,
): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('$args.')) {
      return args[value.slice('$args.'.length)];
    }
    if (value.startsWith('$steps.')) {
      const path = value.slice('$steps.'.length).split('.');
      let cur: unknown = stepOutputs;
      for (const seg of path) {
        if (cur === null || typeof cur !== 'object') return undefined;
        cur = (cur as Record<string, unknown>)[seg];
      }
      return cur;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => resolveTemplateValue(v, args, stepOutputs));
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const resolved = resolveTemplateValue(v, args, stepOutputs);
      if (resolved !== undefined) out[k] = resolved;
    }
    return out;
  }
  return value;
}

/**
 * Validates that every FacadeCommandSpec in `template` declares an `EffectProfile`
 * at least as conservative as the worst-case rollup of its member command steps.
 */
export function validateFacadeEffects(
  template: AggregateTemplate,
  registry: ComponentRegistry,
): void {
  const slotMap = new Map(template.memberSlots.map((s) => [s.slot, s]));

  for (const facade of template.facadeCommands) {
    const stepEffects: Array<{ mode: CommandMode; effect: EffectProfile }> = [];
    for (const step of facade.steps) {
      const slot = slotMap.get(step.targetSlot);
      if (!slot) {
        throw new Error(
          `AggregateTemplate "${template.kind}": facade "${facade.definition.id}" references unknown slot "${step.targetSlot}"`,
        );
      }

      // Inspect registered component definitions or live instances matching this slot's accepted kinds
      let found: { mode: CommandMode; effect: EffectProfile } | undefined;
      for (const inst of registry.list()) {
        const card = inst.inspect('L0');
        const matches = slot.acceptedKinds.some((pat) =>
          pat === '*'
            ? true
            : pat.endsWith('.*')
              ? card.kind.startsWith(pat.slice(0, -1))
              : card.kind === pat,
        );
        if (!matches) continue;
        const l1 = inst.inspect('L1');
        const cmd = l1.commands.find((c) => c.id === step.commandId);
        if (cmd) {
          found = { mode: cmd.mode, effect: cmd.effect };
          break;
        }
      }

      if (found) {
        stepEffects.push(found);
      }
    }

    if (stepEffects.length > 0) {
      const required = rollupWorstCaseEffect(stepEffects, {
        multiStepRollback: facade.rollbackOnFailure,
      });
      if (!isEffectAtLeastAsConservative(facade.definition.effect, required)) {
        throw new Error(
          `AggregateTemplate "${template.kind}": facade "${facade.definition.id}" declares EffectProfile ${JSON.stringify(
            facade.definition.effect,
          )} which is less conservative than required ${JSON.stringify(required)}`,
        );
      }
    }
  }
}

export async function executeFacadeCommand<T = unknown>(params: {
  manifest: AggregateManifest;
  facade: FacadeCommandSpec;
  args: Record<string, unknown>;
  actor: Actor;
  meta: { idempotencyKey: string; traceId: string; correlationId: string };
  bus: ThylasBusRuntime;
}): Promise<ExecutionReceipt<T>> {
  const { manifest, facade, args, actor, meta, bus } = params;
  const stepOutputs: Record<string, unknown> = {};
  const undoStack: string[] = [];

  for (const step of facade.steps) {
    const targetMember = manifest.members.find((m) => m.slot === step.targetSlot);
    if (!targetMember) {
      return compensateAndFail<T>({
        bus,
        actor,
        undoStack,
        rollback: facade.rollbackOnFailure,
        traceId: meta.traceId,
        message: `Facade "${facade.definition.id}" requires slot "${step.targetSlot}", which is not bound`,
        errorKind: 'precondition_failed',
      });
    }

    const stepArgs = resolveTemplateValue(step.argTemplate, args, stepOutputs) as Record<string, unknown>;
    const receipt = await bus.invoke({
      actor,
      targetId: targetMember.targetId,
      commandId: step.commandId,
      args: stepArgs,
      idempotencyKey: `${meta.idempotencyKey}:${step.stepId}`,
      traceId: `${meta.traceId}:${step.stepId}`,
      correlationId: meta.correlationId,
      causationId: meta.traceId,
    });

    if (receipt.status === 'executed') {
      stepOutputs[step.stepId] = receipt.result.data;
      if (receipt.undoId) undoStack.push(receipt.undoId);
      continue;
    }

    // Any denial, failure, pending gate, or deferred review aborts remaining facade steps
    if (receipt.status === 'denied') {
      await compensateOnly(bus, actor, undoStack, facade.rollbackOnFailure);
      return receipt as ExecutionReceipt<T>;
    }
    if (receipt.status === 'pending_gate' || receipt.status === 'deferred_review') {
      await compensateOnly(bus, actor, undoStack, facade.rollbackOnFailure);
      return receipt as ExecutionReceipt<T>;
    }

    return compensateAndFail<T>({
      bus,
      actor,
      undoStack,
      rollback: facade.rollbackOnFailure,
      traceId: meta.traceId,
      message: receipt.error.message,
      errorKind: receipt.error.kind,
    });
  }

  return {
    status: 'executed',
    traceId: meta.traceId,
    governance: {
      mode: 'AUTO_PASS',
      reason: `Facade "${facade.definition.id}" completed all ${facade.steps.length} step(s) via Bus`,
      matchedRule: 'facade.completed',
      ring0Enforced: false,
    },
    result: {
      ok: true,
      data: { facadeId: facade.definition.id, stepOutputs } as T,
    },
  };
}

async function compensateOnly(
  bus: ThylasBusRuntime,
  actor: Actor,
  undoStack: string[],
  rollback: boolean,
): Promise<{ status: 'clean' | 'partial_rollback'; remainingUndoIds: string[] }> {
  if (!rollback || undoStack.length === 0) {
    return { status: 'clean', remainingUndoIds: [...undoStack] };
  }
  const remaining: string[] = [];
  for (let i = undoStack.length - 1; i >= 0; i -= 1) {
    const undoId = undoStack[i]!;
    const res = await bus.undo(undoId, actor);
    if (!res.ok) remaining.push(undoId);
  }
  return {
    status: remaining.length === 0 ? 'clean' : 'partial_rollback',
    remainingUndoIds: remaining,
  };
}

async function compensateAndFail<T>(params: {
  bus: ThylasBusRuntime;
  actor: Actor;
  undoStack: string[];
  rollback: boolean;
  traceId: string;
  message: string;
  errorKind: 'precondition_failed' | 'conflict' | 'not_found' | 'invalid_input' | 'degraded' | 'rate_limited' | 'timeout' | 'aborted' | 'upstream_error' | 'internal_error';
}): Promise<ExecutionReceipt<T>> {
  const comp = await compensateOnly(params.bus, params.actor, params.undoStack, params.rollback);
  const partial = comp.status === 'partial_rollback';
  return {
    status: 'failed',
    traceId: params.traceId,
    governance: {
      mode: 'AUTO_PASS',
      reason: partial
        ? 'Facade failed and Saga compensation encountered conflicts'
        : 'Facade failed and completed Saga rollback',
      matchedRule: partial ? 'facade.partial_rollback' : 'facade.rolled_back',
      ring0Enforced: false,
    },
    error: {
      kind: partial ? 'conflict' : params.errorKind,
      message: params.message,
      retryable: partial ? true : false,
      ...(partial
        ? { details: { compensationStatus: 'partial_rollback', remainingUndoIds: comp.remainingUndoIds } }
        : {}),
    },
  };
}
