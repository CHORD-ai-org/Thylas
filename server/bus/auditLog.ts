/// <reference types="node" />
/**
 * Append-Only Immutable Audit Log (Line 1 · W3).
 *
 * Serves both compliance provenance and the read-only event tap seam reserved
 * for Phase 2 Meta Cognition (zero mutation APIs are exposed).
 */
import type { AuditLogEntry } from '../../src/lib/bus.ts';

export class AuditLog {
  private readonly entries: AuditLogEntry[] = [];
  private seq = 0;

  append(entry: Omit<AuditLogEntry, 'seq'>): AuditLogEntry {
    this.seq += 1;
    const frozen: AuditLogEntry = structuredClone({
      ...entry,
      seq: this.seq,
    });
    this.entries.push(frozen);
    return structuredClone(frozen);
  }

  query(filter?: {
    correlationId?: string;
    targetId?: string;
    sinceSeq?: number;
    limit?: number;
  }): AuditLogEntry[] {
    let out = this.entries.filter((entry) => {
      if (filter?.correlationId && entry.correlationId !== filter.correlationId) return false;
      if (filter?.targetId && entry.targetId !== filter.targetId) return false;
      if (filter?.sinceSeq !== undefined && entry.seq <= filter.sinceSeq) return false;
      return true;
    });
    if (filter?.limit !== undefined && filter.limit > 0 && out.length > filter.limit) {
      out = out.slice(-filter.limit);
    }
    return out.map((e) => structuredClone(e));
  }

  get size(): number {
    return this.entries.length;
  }
}
