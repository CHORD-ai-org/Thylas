/**
 * Pure presentation model for Coworker CoT timeline rows.
 *
 * These types describe what the UI renders — they are NOT a WAM wire contract
 * and own no backend state or execution logic (AGENT.md §2.3, §3.4).
 */

export type CotCategory =
  | 'reasoning'
  | 'task'
  | 'gsc'
  | 'component'
  | 'coworker'
  | 'gate';

export type CotActionKind =
  | 'thinking'
  | 'reflection'
  | 'task.create'
  | 'task.start'
  | 'task.complete'
  | 'task.block'
  | 'gsc.query'
  | 'gsc.append'
  | 'gsc.propose'
  | 'gsc.snapshot'
  | 'component.read'
  | 'component.write'
  | 'component.exec'
  | 'component.health'
  | 'coworker.delegate'
  | 'coworker.ask'
  | 'coworker.challenge'
  | 'coworker.handoff'
  | 'coworker.publish'
  | 'topology.switch'
  | 'gate.policy'
  | 'gate.approval';

export type CotStatus = 'done' | 'active' | 'running' | 'blocked' | 'error';

export type CotTagTone = 'muted' | 'ok' | 'warn' | 'error';

export type CotDiffStat = {
  added?: number;
  removed?: number;
};

export type CotTag = {
  label: string;
  tone?: CotTagTone;
};

export type CotSnapshotSlice = {
  source: string;
  revision: string;
  budget: string;
  truncated?: boolean;
  drifted?: boolean;
  note?: string;
};

export type CotDiffLine = {
  type: 'ctx' | 'add' | 'del';
  text: string;
};

export type CotDetail =
  | {
      kind: 'thought';
      text: string;
      bullets?: string[];
    }
  | {
      kind: 'diff';
      target: string;
      provenance?: string;
      lines: CotDiffLine[];
    }
  | {
      kind: 'snapshot';
      revision: string;
      budgetUsed: string;
      entries: CotSnapshotSlice[];
    }
  | {
      kind: 'command';
      commandId: string;
      revision?: string;
      undoToken?: string;
      args: Record<string, string>;
      resultSummary: string;
    }
  | {
      kind: 'envelope';
      envelopeId: string;
      primitive: string;
      from: string;
      to: string;
      contextRefs: string[];
      budget?: string;
      note: string;
    }
  | {
      kind: 'health';
      component: string;
      status: 'active' | 'degraded' | 'unavailable';
      reasonCode?: string;
      message: string;
    }
  | {
      kind: 'approval';
      riskTier: 'L2' | 'L3';
      operation: string;
      target: string;
      summary: string;
      decision?: 'pending' | 'approved' | 'rejected';
    };

export type CotItem = {
  id: string;
  category: CotCategory;
  action: CotActionKind;
  status: CotStatus;
  /** Primary short action text (e.g. "深度思考", "写入", "Delegated to"). */
  label: string;
  /** Optional target emphasized slightly differently (filename, chunk, member). */
  target?: string;
  /** Optional inline code/mono token (e.g. command id or revision). */
  mono?: string;
  /** Optional restrained diff counter rendered in --ok / --error. */
  diff?: CotDiffStat;
  /** Optional quiet micro-tag (e.g. "L2", "degraded", "1.2k/4k", "denied"). */
  tag?: CotTag;
  /** Duration in milliseconds; omitted when unmeasured or still empty. */
  durationMs?: number;
  /** When false or detail omitted, no disclosure chevron is shown. */
  expandable?: boolean;
  /** Inline expandable detail payload. */
  detail?: CotDetail;
  /** Optional actor name for multi-coworker timelines. */
  actor?: string;
};

export type CotDensity = 'compact' | 'default' | 'relaxed';

export type CotLocale = 'zh' | 'en';
