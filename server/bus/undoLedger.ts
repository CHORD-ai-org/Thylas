/// <reference types="node" />
/**
 * Ring 0 Undo Ledger (Line 1 · W3).
 *
 * Records `InverseHandle`s emitted by reversible executions so callers can
 * safely invoke `bus.undo(undoId, actor)` with mandatory `expectedRevision`
 * protection against overwriting newer revisions.
 */
import type { UndoRecord, UndoRecordStatus } from '../../src/lib/bus.ts';
import type { InverseHandle } from '../../src/lib/component.ts';

export class UndoLedger {
  private readonly records = new Map<string, UndoRecord>();
  private seq = 0;

  register(params: {
    traceId: string;
    targetId: string;
    originalCommandId: string;
    actorId: string;
    inverse: InverseHandle;
    createdAt: string;
    expiresAt?: string;
  }): UndoRecord {
    this.seq += 1;
    const record: UndoRecord = {
      id: `undo-${this.seq}`,
      traceId: params.traceId,
      targetId: params.targetId,
      originalCommandId: params.originalCommandId,
      actorId: params.actorId,
      inverse: structuredClone(params.inverse),
      status: 'available',
      createdAt: params.createdAt,
      ...(params.expiresAt ? { expiresAt: params.expiresAt } : {}),
    };
    this.records.set(record.id, record);
    return structuredClone(record);
  }

  get(undoId: string): UndoRecord | null {
    const rec = this.records.get(undoId);
    return rec ? structuredClone(rec) : null;
  }

  updateStatus(
    undoId: string,
    status: UndoRecordStatus,
    resolvedAt: string,
    redoId?: string,
  ): UndoRecord | null {
    const rec = this.records.get(undoId);
    if (!rec) return null;
    rec.status = status;
    rec.resolvedAt = resolvedAt;
    if (redoId) rec.redoId = redoId;
    return structuredClone(rec);
  }

  list(filter?: { targetId?: string; status?: UndoRecordStatus }): UndoRecord[] {
    const out: UndoRecord[] = [];
    for (const rec of this.records.values()) {
      if (filter?.targetId && rec.targetId !== filter.targetId) continue;
      if (filter?.status && rec.status !== filter.status) continue;
      out.push(structuredClone(rec));
    }
    return out;
  }
}
