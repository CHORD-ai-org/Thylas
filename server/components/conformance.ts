/// <reference types="node" />
/**
 * Generic 8-Invariant Component Conformance Test Suite (Line 1 · W1).
 *
 * Implements the 8 mandatory contract invariants from `02-component-spec.md` §10.2.
 * Every built-in, connector, and custom Component MUST pass this suite before landing.
 */
import { describe, expect, it } from 'vitest';
import {
  findLeakedSecrets,
  type CommandExecutionContext,
  type ComponentInstance,
} from '../../src/lib/component.ts';

export type ConformanceCommandCall = {
  commandId: string;
  args: Record<string, unknown>;
};

export type ConformanceHarness = {
  instance: ComponentInstance;
  /** Secret canary strings injected into the component config/upstream that MUST NEVER leak. */
  secretCanaries?: string[];
  /** A safe read command (or null if none) for health & leak verification. */
  readCall?: ConformanceCommandCall;
  /**
   * Transitions the instance into `degraded` or `unavailable` and returns an
   * optional restore hook.
   */
  simulateDegraded: () => Promise<{
    expectedState: 'degraded' | 'unavailable';
    expectedReasonCode?: string;
    restore?: () => Promise<void>;
  }>;
  /**
   * Snapshot options that force budget truncation (`truncated: true`).
   * Optional when a component has too little data to exceed a budget; when provided,
   * the suite strictly asserts `truncated === true`.
   */
  tightSnapshotOptions?: {
    selector?: Record<string, unknown>;
    budget: { maxBytes?: number; maxItems?: number };
  };
  /**
   * Mutation scenario covering Invariants #4 (optimistic concurrency),
   * #5 (idempotency replay & args mismatch), and #6 (InverseHandle undo + conflict guard).
   * Omit ONLY for strictly read-only components (the suite will assert zero mutate commands exist).
   */
  mutation?: {
    makeWriteCall: (step: number) => ConformanceCommandCall;
    /** Must differ in args from `makeWriteCall(1)` for idempotency mismatch check. */
    conflictingCall?: ConformanceCommandCall;
  };
  /**
   * Optional slow command call used to verify Invariant #7 (timeout & AbortSignal).
   * If omitted, Invariant #7 still verifies pre-aborted AbortSignal handling.
   */
  slowCall?: ConformanceCommandCall;
  /** Optional cleanup hook run after each test. */
  cleanup?: () => Promise<void>;
};

let seq = 0;

export function makeTestCtx(overrides?: Partial<CommandExecutionContext>): CommandExecutionContext {
  seq += 1;
  return {
    idempotencyKey: overrides?.idempotencyKey ?? `idem-test-${seq}`,
    traceId: overrides?.traceId ?? `trace-test-${seq}`,
    issuedAt: overrides?.issuedAt ?? new Date().toISOString(),
    timeoutMs: overrides?.timeoutMs ?? 5_000,
    ...(overrides?.expectedRevision !== undefined ? { expectedRevision: overrides.expectedRevision } : {}),
    ...(overrides?.signal ? { signal: overrides.signal } : {}),
  };
}

export function runComponentConformanceSuite(
  suiteName: string,
  createHarness: () => Promise<ConformanceHarness>,
): void {
  describe(`Component Conformance: ${suiteName}`, () => {
    it('1. progressive disclosure: L0 card, L1 summaries, L2 exact filtered schemas', async () => {
      const h = await createHarness();
      try {
        const l0 = h.instance.inspect('L0');
        expect(l0.id).toBe(h.instance.id);
        expect(l0.kind).toBe(h.instance.kind);
        expect(l0.version).toBe(h.instance.version);
        expect(l0.summary.length).toBeGreaterThan(0);
        expect(l0.forWork.length).toBeGreaterThan(0);
        expect(l0.notFor.length).toBeGreaterThan(0);
        expect('commands' in l0).toBe(false);
        expect('emits' in l0).toBe(false);
        expect(JSON.stringify(l0).length).toBeLessThan(2000);

        const l1 = h.instance.inspect('L1');
        expect(l1.commands.length).toBe(l0.commandCount);
        expect(l1.emits.length).toBe(l0.eventCount);
        for (const cmd of l1.commands) {
          expect(cmd.id.length).toBeGreaterThan(0);
          expect(cmd.summary.length).toBeGreaterThan(0);
          expect(['read', 'propose', 'mutate']).toContain(cmd.mode);
          expect(cmd.effect).toBeDefined();
          expect('inputSchema' in cmd).toBe(false);
        }

        const l2Full = h.instance.inspect('L2');
        expect(l2Full.commands.length).toBe(l0.commandCount);
        expect(l2Full.emits.length).toBe(l0.eventCount);
        for (const cmd of l2Full.commands) {
          expect(cmd.inputSchema).toBeDefined();
        }

        if (l1.commands.length > 0) {
          const picked = l1.commands[0]!.id;
          const l2Filtered = h.instance.inspect('L2', { commandIds: [picked] });
          expect(l2Filtered.commands.map((c) => c.id)).toEqual([picked]);
        }
        if (l1.emits.length > 0) {
          const pickedEvt = l1.emits[0]!.type;
          const l2FilteredEvt = h.instance.inspect('L2', { eventTypes: [pickedEvt] });
          expect(l2FilteredEvt.emits.map((e) => e.type)).toEqual([pickedEvt]);
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('2. honest health degradation: reports degraded/unavailable and refuses fake data', async () => {
      const h = await createHarness();
      try {
        const before = await h.instance.health();
        expect(before.state).toBe('active');
        expect(before.checkedAt.length).toBeGreaterThan(0);

        const sim = await h.simulateDegraded();
        const degraded = await h.instance.health();
        expect(degraded.state).toBe(sim.expectedState);
        expect(degraded.reasonCode).toBeTruthy();
        if (sim.expectedReasonCode) {
          expect(degraded.reasonCode).toBe(sim.expectedReasonCode);
        }

        const probeCall = h.readCall ?? h.mutation?.makeWriteCall(1);
        if (probeCall) {
          const res = await h.instance.execute(probeCall.commandId, probeCall.args, makeTestCtx());
          expect(res.ok).toBe(false);
          if (!res.ok) {
            expect(res.error.kind).toBe('degraded');
            expect(res.error.reasonCode).toBeTruthy();
          }
        }

        if (sim.restore) {
          await sim.restore();
          const after = await h.instance.health();
          expect(after.state).toBe('active');
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('3. snapshot determinism, ifNoneMatch zero-payload probe, and budget truncation', async () => {
      const h = await createHarness();
      try {
        const snap1 = await h.instance.snapshot();
        expect(snap1.notModified).toBe(false);
        if (snap1.notModified) return;
        expect(snap1.componentId).toBe(h.instance.id);
        expect(snap1.revision.length).toBeGreaterThan(0);
        expect(['strong', 'weak']).toContain(snap1.revisionStrength);
        expect(snap1.contentHash).toMatch(/^[0-9a-f]{64}$/);

        const snap2 = await h.instance.snapshot();
        expect(snap2.notModified).toBe(false);
        if (!snap2.notModified) {
          expect(snap2.revision).toBe(snap1.revision);
          expect(snap2.contentHash).toBe(snap1.contentHash);
        }

        const probe = await h.instance.snapshot({ ifNoneMatch: snap1.revision });
        expect(probe.notModified).toBe(true);
        expect(probe.revision).toBe(snap1.revision);
        expect('data' in probe).toBe(false);

        if (h.tightSnapshotOptions) {
          const tight = await h.instance.snapshot(h.tightSnapshotOptions);
          expect(tight.notModified).toBe(false);
          if (!tight.notModified) {
            expect(tight.truncated).toBe(true);
          }
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('4. optimistic concurrency: stale expectedRevision returns conflict without mutating state', async () => {
      const h = await createHarness();
      try {
        if (!h.mutation) {
          const l1 = h.instance.inspect('L1');
          expect(l1.commands.every((c) => c.mode === 'read')).toBe(true);
          return;
        }
        const before = await h.instance.snapshot();
        expect(before.notModified).toBe(false);
        if (before.notModified) return;

        const call = h.mutation.makeWriteCall(1);
        const res = await h.instance.execute(
          call.commandId,
          call.args,
          makeTestCtx({ expectedRevision: 'stale-rev-definitely-wrong' }),
        );
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error.kind).toBe('conflict');
          expect(res.error.currentRevision).toBe(before.revision);
        }

        const after = await h.instance.snapshot();
        expect(after.notModified).toBe(false);
        if (!after.notModified) {
          expect(after.revision).toBe(before.revision);
          expect(after.contentHash).toBe(before.contentHash);
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('5. keyed idempotency: same key replays identically; mismatched args return conflict', async () => {
      const h = await createHarness();
      try {
        if (!h.mutation) {
          const l1 = h.instance.inspect('L1');
          expect(l1.commands.every((c) => c.effect.mutation === 'none')).toBe(true);
          return;
        }
        const call = h.mutation.makeWriteCall(1);
        const l1 = h.instance.inspect('L1');
        const cmd = l1.commands.find((c) => c.id === call.commandId);
        expect(cmd?.effect.idempotency).toBe('keyed');

        const sharedKey = 'idem-conformance-replay-key';
        const first = await h.instance.execute(
          call.commandId,
          call.args,
          makeTestCtx({ idempotencyKey: sharedKey }),
        );
        expect(first.ok).toBe(true);
        const afterFirst = await h.instance.snapshot();

        const replay = await h.instance.execute(
          call.commandId,
          call.args,
          makeTestCtx({ idempotencyKey: sharedKey }),
        );
        expect(replay).toEqual(first);
        const afterReplay = await h.instance.snapshot();
        expect(afterReplay.notModified).toBe(false);
        if (!afterFirst.notModified && !afterReplay.notModified) {
          expect(afterReplay.revision).toBe(afterFirst.revision);
          expect(afterReplay.contentHash).toBe(afterFirst.contentHash);
        }

        const conflicting = h.mutation.conflictingCall ?? h.mutation.makeWriteCall(2);
        const mismatch = await h.instance.execute(
          conflicting.commandId,
          conflicting.args,
          makeTestCtx({ idempotencyKey: sharedKey }),
        );
        expect(mismatch.ok).toBe(false);
        if (!mismatch.ok) {
          expect(mismatch.error.kind).toBe('conflict');
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('6. InverseHandle rollback restores prior state and rejects stale undo conflicts', async () => {
      const h = await createHarness();
      try {
        if (!h.mutation) {
          const l1 = h.instance.inspect('L1');
          expect(l1.commands.every((c) => c.mode === 'read')).toBe(true);
          return;
        }

        // Sub-case A: Immediate rollback restores exact prior contentHash
        const snap0 = await h.instance.snapshot();
        expect(snap0.notModified).toBe(false);
        if (snap0.notModified) return;

        const write1 = h.mutation.makeWriteCall(1);
        const res1 = await h.instance.execute(write1.commandId, write1.args, makeTestCtx());
        expect(res1.ok).toBe(true);
        if (!res1.ok) return;
        expect(res1.inverse).toBeDefined();
        expect(res1.inverse?.expectedRevision).toBeTruthy();

        const undo1 = await h.instance.execute(
          res1.inverse!.commandId,
          res1.inverse!.args,
          makeTestCtx({ expectedRevision: res1.inverse!.expectedRevision }),
        );
        expect(undo1.ok).toBe(true);

        const snapAfterUndo = await h.instance.snapshot();
        expect(snapAfterUndo.notModified).toBe(false);
        if (!snapAfterUndo.notModified) {
          expect(snapAfterUndo.contentHash).toBe(snap0.contentHash);
        }

        // Sub-case B: Stale undo after a newer revision MUST return conflict
        const write2 = h.mutation.makeWriteCall(2);
        const res2 = await h.instance.execute(write2.commandId, write2.args, makeTestCtx());
        expect(res2.ok).toBe(true);
        if (!res2.ok || !res2.inverse) return;

        const write3 = h.mutation.makeWriteCall(3);
        const res3 = await h.instance.execute(write3.commandId, write3.args, makeTestCtx());
        expect(res3.ok).toBe(true);
        const snap3 = await h.instance.snapshot();

        const staleUndo = await h.instance.execute(
          res2.inverse.commandId,
          res2.inverse.args,
          makeTestCtx({ expectedRevision: res2.inverse.expectedRevision }),
        );
        expect(staleUndo.ok).toBe(false);
        if (!staleUndo.ok) {
          expect(staleUndo.error.kind).toBe('conflict');
        }

        const snapAfterStale = await h.instance.snapshot();
        if (!snap3.notModified && !snapAfterStale.notModified) {
          expect(snapAfterStale.contentHash).toBe(snap3.contentHash);
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('7. timeout and AbortSignal cancellation return structured errors', async () => {
      const h = await createHarness();
      try {
        const probeCall = h.slowCall ?? h.readCall ?? h.mutation?.makeWriteCall(1);
        if (!probeCall) return;

        const preAborted = new AbortController();
        preAborted.abort();
        const abortedRes = await h.instance.execute(
          probeCall.commandId,
          probeCall.args,
          makeTestCtx({ signal: preAborted.signal }),
        );
        expect(abortedRes.ok).toBe(false);
        if (!abortedRes.ok) {
          expect(abortedRes.error.kind).toBe('aborted');
          expect(abortedRes.error.retryable).toBe(false);
        }

        if (h.slowCall) {
          const timedOut = await h.instance.execute(
            h.slowCall.commandId,
            h.slowCall.args,
            makeTestCtx({ timeoutMs: 30 }),
          );
          expect(timedOut.ok).toBe(false);
          if (!timedOut.ok) {
            expect(timedOut.error.kind).toBe('timeout');
            expect(timedOut.error.retryable).toBe(true);
          }

          const liveAbort = new AbortController();
          setTimeout(() => liveAbort.abort(), 20);
          const cancelled = await h.instance.execute(
            h.slowCall.commandId,
            h.slowCall.args,
            makeTestCtx({ timeoutMs: 5_000, signal: liveAbort.signal }),
          );
          expect(cancelled.ok).toBe(false);
          if (!cancelled.ok) {
            expect(cancelled.error.kind).toBe('aborted');
          }
        }
      } finally {
        await h.cleanup?.();
      }
    });

    it('8. zero credential leakage across inspect, snapshot, execute, errors, and events', async () => {
      const h = await createHarness();
      try {
        const secrets = h.secretCanaries ?? [];
        if (secrets.length === 0) return;

        const surfaces: unknown[] = [
          h.instance.inspect('L0'),
          h.instance.inspect('L1'),
          h.instance.inspect('L2'),
          await h.instance.health(),
          await h.instance.snapshot(),
        ];

        if (h.readCall) {
          surfaces.push(await h.instance.execute(h.readCall.commandId, h.readCall.args, makeTestCtx()));
        }
        if (h.mutation) {
          const call = h.mutation.makeWriteCall(1);
          surfaces.push(await h.instance.execute(call.commandId, call.args, makeTestCtx()));
        }

        const sim = await h.simulateDegraded();
        surfaces.push(await h.instance.health());
        if (h.readCall) {
          surfaces.push(await h.instance.execute(h.readCall.commandId, h.readCall.args, makeTestCtx()));
        }
        if (sim.restore) await sim.restore();

        const leaked = findLeakedSecrets(surfaces, secrets);
        expect(leaked).toEqual([]);
      } finally {
        await h.cleanup?.();
      }
    });
  });
}
