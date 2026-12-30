/// <reference types="node" />
/**
 * ComponentRegistry & bounded-sync command execution runtime (Line 1 · W1).
 *
 * - Separates static `ComponentDefinition` blueprints from live `ComponentInstance`s
 * - Injects isolated `ComponentRuntimeDeps` scoped strictly to `(instanceId, scope)`
 * - Provides reusable `executeWithGuard` (timeout + AbortSignal) and
 *   `runCommandPipeline` (schema, health, revision, idempotency, atomic execution)
 */
import {
  commandFail,
  computeArgsHash,
  isSameScope,
  validateArgsAgainstSchema,
  type CommandDefinition,
  type CommandExecutionContext,
  type CommandResult,
  type ComponentCard,
  type ComponentDefinition,
  type ComponentHealthReport,
  type ComponentInstance,
  type ComponentRuntimeDeps,
  type ComponentScope,
} from '../../src/lib/component.ts';
import { sha256Hex } from '../../src/lib/hash.ts';
import { createIdempotencyStore, type IdempotencyStore } from './idempotency.ts';
import { buildInstanceNamespace, createMemoryStateStore, type ScopedStateStore } from './storage.ts';

export const DEFAULT_EXECUTE_TIMEOUT_MS = 15_000;

export type HealthTransitionListener = (event: {
  instanceId: string;
  kind: string;
  scope: ComponentScope;
  report: ComponentHealthReport;
}) => void;

export type ComponentRegistryOptions = {
  stateStore?: ScopedStateStore;
  idempotencyStore?: IdempotencyStore;
  nowIso?: () => string;
  onHealthTransition?: HealthTransitionListener;
};

export type InstantiateOptions<TConfig = Record<string, unknown>> = {
  id: string;
  kind: string;
  scope: ComponentScope;
  config: TConfig;
  autoInit?: boolean;
};

export type ListInstancesFilter = {
  kind?: string;
  scope?: ComponentScope;
  projectableOnly?: boolean;
};

/**
 * Runs an async command handler inside a bounded-sync timeout + AbortSignal guard.
 * Guarantees clean structured `timeout` or `aborted` results with zero leaked timers.
 */
export async function executeWithGuard<T>(
  ctx: Pick<CommandExecutionContext, 'timeoutMs' | 'signal'>,
  handler: (signal: AbortSignal) => Promise<CommandResult<T>>,
): Promise<CommandResult<T>> {
  if (ctx.signal?.aborted) {
    return commandFail('aborted', 'Command was aborted before execution started');
  }

  const timeoutMs =
    Number.isFinite(ctx.timeoutMs) && ctx.timeoutMs > 0 ? ctx.timeoutMs : DEFAULT_EXECUTE_TIMEOUT_MS;
  const controller = new AbortController();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let onExternalAbort: (() => void) | undefined;

  const outcome = await new Promise<CommandResult<T>>((resolve) => {
    let settled = false;
    const finish = (result: CommandResult<T>) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    timer = setTimeout(() => {
      controller.abort(new Error('timeout'));
      finish(commandFail('timeout', `Command exceeded timeout of ${timeoutMs}ms`));
    }, timeoutMs);

    if (ctx.signal) {
      onExternalAbort = () => {
        controller.abort(ctx.signal?.reason);
        finish(commandFail('aborted', 'Command execution was aborted by caller'));
      };
      ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    Promise.resolve()
      .then(() => handler(controller.signal))
      .then(
        (res) => finish(res),
        (err: unknown) => {
          if (controller.signal.aborted) {
            if (ctx.signal?.aborted) {
              finish(commandFail('aborted', 'Command execution was aborted by caller'));
            } else {
              finish(commandFail('timeout', `Command exceeded timeout of ${timeoutMs}ms`));
            }
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          finish(commandFail('internal_error', message));
        },
      );
  });

  if (timer !== undefined) clearTimeout(timer);
  if (ctx.signal && onExternalAbort) {
    ctx.signal.removeEventListener('abort', onExternalAbort);
  }
  return outcome;
}

/**
 * Standard 4-step command execution pipeline for Component implementations:
 * 1. Contract check (command exists + JSON Schema validation)
 * 2. Lifecycle, health & optimistic revision check
 * 3. Keyed idempotency check (replay or args-mismatch conflict)
 * 4. Bounded-sync execution with timeout/abort + receipt persistence
 */
export async function runCommandPipeline<T = unknown>(params: {
  commands: readonly CommandDefinition[];
  commandId: string;
  args: Record<string, unknown>;
  ctx: CommandExecutionContext;
  deps: ComponentRuntimeDeps;
  getHealth: () => Promise<ComponentHealthReport>;
  getRevision?: () => Promise<string | undefined>;
  allowWhenDegraded?: boolean;
  handler: (cmd: CommandDefinition, signal: AbortSignal) => Promise<CommandResult<T>>;
}): Promise<CommandResult<T>> {
  const cmd = params.commands.find((c) => c.id === params.commandId);
  if (!cmd) {
    return commandFail('not_found', `Unknown command "${params.commandId}"`);
  }

  // 1. Contract validation
  const issues = validateArgsAgainstSchema(cmd.inputSchema, params.args);
  if (issues.length > 0) {
    return commandFail(
      'invalid_input',
      `Invalid arguments for "${cmd.id}": ${issues.map((i) => `${i.path || '$'} ${i.message}`).join('; ')}`,
      { details: issues },
    );
  }

  // 2. Lifecycle & health check
  const health = await params.getHealth();
  if (health.state === 'paused' || health.state === 'disposed') {
    return commandFail('precondition_failed', `Component is ${health.state}`, {
      reasonCode: health.reasonCode ?? `lifecycle_${health.state}`,
    });
  }
  if (!params.allowWhenDegraded && (health.state === 'degraded' || health.state === 'unavailable')) {
    return commandFail(
      'degraded',
      health.message ?? `Component is ${health.state}`,
      { reasonCode: health.reasonCode ?? health.state },
    );
  }

  // 3. Keyed idempotency check (checked BEFORE revision guard so safe retries
  //    of an already-applied write replay cleanly instead of failing with conflict)
  const isKeyed = cmd.effect.idempotency === 'keyed';
  const argsHash = isKeyed ? computeArgsHash(params.args) : '';
  if (isKeyed && params.ctx.idempotencyKey) {
    const existing = await params.deps.getIdempotentReceipt(cmd.id, params.ctx.idempotencyKey);
    if (existing) {
      if (existing.argsHash !== argsHash) {
        return commandFail(
          'conflict',
          `Idempotency key "${params.ctx.idempotencyKey}" was already used with different arguments`,
          { reasonCode: 'idempotency_args_mismatch' },
        );
      }
      return structuredClone(existing.result) as CommandResult<T>;
    }
  }

  // 4. Optimistic concurrency check
  if (params.ctx.expectedRevision !== undefined && params.getRevision) {
    const currentRevision = await params.getRevision();
    if (currentRevision !== undefined && currentRevision !== params.ctx.expectedRevision) {
      return commandFail(
        'conflict',
        `Expected revision "${params.ctx.expectedRevision}", but current revision is "${currentRevision}"`,
        {
          reasonCode: 'revision_mismatch',
          currentRevision,
        },
      );
    }
  }

  // 5. Bounded-sync execution
  const result = await executeWithGuard<T>(params.ctx, (signal) => params.handler(cmd, signal));

  // Persist keyed idempotency receipts for settled outcomes (do NOT cache timeout/aborted/rate_limited/upstream_error)
  if (
    isKeyed &&
    params.ctx.idempotencyKey &&
    (result.ok ||
      (result.error.kind !== 'timeout' &&
        result.error.kind !== 'aborted' &&
        result.error.kind !== 'rate_limited' &&
        result.error.kind !== 'upstream_error'))
  ) {
    await params.deps.saveIdempotentReceipt(cmd.id, params.ctx.idempotencyKey, argsHash, result);
  }

  return result;
}

export class ComponentRegistry {
  private readonly definitions = new Map<string, ComponentDefinition<unknown>>();
  private readonly instances = new Map<string, ComponentInstance>();
  private readonly stateStore: ScopedStateStore;
  private readonly idempotencyStore: IdempotencyStore;
  private readonly nowIso: () => string;
  private readonly onHealthTransition?: HealthTransitionListener;

  constructor(options?: ComponentRegistryOptions) {
    this.stateStore = options?.stateStore ?? createMemoryStateStore();
    this.idempotencyStore = options?.idempotencyStore ?? createIdempotencyStore(this.stateStore);
    this.nowIso = options?.nowIso ?? (() => new Date().toISOString());
    this.onHealthTransition = options?.onHealthTransition;
  }

  register<TConfig = Record<string, unknown>>(definition: ComponentDefinition<TConfig>): void {
    if (this.definitions.has(definition.kind)) {
      throw new Error(`ComponentRegistry: duplicate definition kind "${definition.kind}"`);
    }
    this.definitions.set(definition.kind, definition as ComponentDefinition<unknown>);
  }

  getDefinition(kind: string): ComponentDefinition<unknown> | undefined {
    return this.definitions.get(kind);
  }

  listDefinitions(): ComponentDefinition<unknown>[] {
    return [...this.definitions.values()];
  }

  async instantiate<TConfig = Record<string, unknown>>(
    opts: InstantiateOptions<TConfig>,
  ): Promise<ComponentInstance> {
    const def = this.definitions.get(opts.kind);
    if (!def) {
      throw new Error(`ComponentRegistry: unknown component kind "${opts.kind}"`);
    }
    if (this.instances.has(opts.id)) {
      throw new Error(`ComponentRegistry: duplicate instance id "${opts.id}"`);
    }
    const issues = validateArgsAgainstSchema(def.configSchema, opts.config);
    if (issues.length > 0) {
      throw new Error(
        `ComponentRegistry: invalid config for "${opts.id}" (${opts.kind}): ${issues
          .map((i) => `${i.path || '$'} ${i.message}`)
          .join('; ')}`,
      );
    }

    const namespace = buildInstanceNamespace(opts.id, opts.scope);
    const deps: ComponentRuntimeDeps = {
      instanceId: opts.id,
      scope: structuredClone(opts.scope),
      nowIso: () => this.nowIso(),
      sha256: (input: string) => sha256Hex(input),
      readScopedState: (key) => this.stateStore.read(namespace, key),
      writeScopedState: (key, value) => this.stateStore.write(namespace, key, value),
      getIdempotentReceipt: (commandId, key) =>
        this.idempotencyStore.get(namespace, commandId, key, Date.parse(this.nowIso()) || Date.now()),
      saveIdempotentReceipt: (commandId, key, argsHash, result) =>
        this.idempotencyStore.save(namespace, commandId, key, argsHash, result, this.nowIso()),
      emitHealthTransition: (report) => {
        this.onHealthTransition?.({
          instanceId: opts.id,
          kind: opts.kind,
          scope: structuredClone(opts.scope),
          report: structuredClone(report),
        });
      },
    };

    const instance = def.create({ id: opts.id, scope: structuredClone(opts.scope) }, opts.config, deps);
    if (opts.autoInit !== false) {
      await instance.lifecycle('init');
    }
    this.instances.set(opts.id, instance);
    return instance;
  }

  get(id: string): ComponentInstance | undefined {
    return this.instances.get(id);
  }

  list(filter?: ListInstancesFilter): ComponentInstance[] {
    const out: ComponentInstance[] = [];
    for (const instance of this.instances.values()) {
      const card: ComponentCard = instance.inspect('L0');
      if (filter?.kind && card.kind !== filter.kind) continue;
      if (filter?.scope && !isSameScope(card.scope, filter.scope)) continue;
      if (filter?.projectableOnly && !card.projectable) continue;
      out.push(instance);
    }
    return out;
  }

  async remove(id: string, opts?: { dispose?: boolean }): Promise<boolean> {
    const instance = this.instances.get(id);
    if (!instance) return false;
    if (opts?.dispose) {
      await instance.lifecycle('dispose');
    }
    return this.instances.delete(id);
  }
}
