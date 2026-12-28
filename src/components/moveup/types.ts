import type { CotLocale } from '../cot/types';

/**
 * Pure presentation model for Move UP visual prototypes.
 * Reuses the semantic shape of MVP-DESIGN.md's reserved `ThreadStage`
 * without modifying src/lib/chat.ts or backend persistence.
 */

export type WorkLevel = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export type MoveUpPhase = 'detect' | 'propose' | 'anchored' | 'dismissed' | 'moved_down';

export type MoveUpAxis = 'vertical' | 'horizontal' | 'atomic';

export type MoveUpStage = {
  id: string;
  index: number;
  title: string;
  goal: string;
  status: 'pending' | 'active' | 'done';
  actor?: string;
  gate?: string;
  /** Used to illustrate CP-3: live patch proposed when L5 discovery finds new dependencies. */
  patchState?: 'proposed' | 'revised';
  patchNote?: string;
};

export type ImpactRelation = 'source' | 'downstream' | 'conflict' | 'readonly';

export type ImpactItem = {
  id: string;
  name: string;
  kind: 'file' | 'note' | 'connector' | 'doc';
  relation: ImpactRelation;
  revision?: string;
  driftedTo?: string;
  degraded?: boolean;
  reason: string;
  plannedChange?: string;
  selectable: boolean;
  defaultSelected: boolean;
};

export type AggregateMemberRef = {
  id: string;
  role: string;
  componentKind: string;
  required: boolean;
  status: 'active' | 'degraded' | 'attached';
};

export type MoveUpProposalModel = {
  id: string;
  axis: MoveUpAxis;
  fromLevel: WorkLevel;
  toLevel: WorkLevel;
  targetLabel: string;
  reason: string;
  gateRule: string;
  confirmLabel: string;
  dismissLabel: string;
  anchoredSummary: string;
  movedDownSummary: string;
  componentsAdded: string[];
  stages?: MoveUpStage[];
  impactItems?: ImpactItem[];
};

export type MoveUpCopyLocale = CotLocale;
