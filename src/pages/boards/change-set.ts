/* Canvas change sets: the one transactional path from a proposal to a board edit.

   Pure on purpose — types, validation, hashing, planning. No store, no DOM, no
   React, so the safety branches can be tested without a browser. What it does
   *not* do matters as much: it never writes, never retries a stale base, and
   never applies part of a batch.

   The ruling it encodes: a change set is all-or-nothing. It is valid against
   one exact board state (`base.revision` + `base.sceneHash`), and an approval
   is bound to the canonical payload the user actually saw (`approvalHash`),
   not to a label or an id that could be swapped afterwards. */

import {
  canCommit,
  requiresApproval,
  riskOf,
  validateIntent,
  type Actor,
  type MutationIntent,
  type MutationOp,
  type MutationRisk,
} from '../../lib/mutation';
import { hashOf } from '../../lib/hash';
import {
  CARD_MIN_H,
  CARD_MIN_W,
  SECTION_MIN_H,
  SECTION_MIN_W,
  isCardColor,
  type BoardScene,
  type SceneCard,
  type SceneEdge,
  type SceneSection,
} from './scene';
import { pushHistory, type History } from './history';

export type ChangeSetStatus =
  | 'draft'
  | 'validated'
  | 'awaiting-approval'
  | 'approved'
  | 'applied'
  | 'rejected'
  | 'stale'
  | 'withheld'
  | 'undone';

export type ApprovalMode = 'release' | 'defer' | 'withhold';

export type ValidationError = {
  code:
    | 'invalid-shape'
    | 'duplicate-id'
    | 'unknown-target'
    | 'target-changed'
    | 'stale-base'
    | 'invalid-patch'
    | 'dangling-edge'
    | 'section-mismatch'
    | 'invalid-geometry'
    | 'risk-escalation'
    | 'approval-mismatch'
    | 'cross-board'
    | 'unauthorized'
    | 'no-op';
  opId?: string;
  message: string;
};

export type CardPatch = Partial<
  Pick<SceneCard, 'title' | 'eyebrow' | 'lines' | 'color' | 'folded' | 'ref'>
>;
export type SectionPatch = Partial<Pick<SceneSection, 'title' | 'color' | 'collapsed'>>;
export type EdgePatch = Partial<
  Pick<SceneEdge, 'from' | 'to' | 'fromSide' | 'toSide' | 'shape' | 'direction' | 'label' | 'bend'>
>;

export type CanvasOp =
  | { opId: string; kind: 'create-card'; card: SceneCard }
  | { opId: string; kind: 'update-card'; cardId: string; patch: CardPatch; expectedHash?: string }
  | {
      opId: string;
      kind: 'move-card';
      cardId: string;
      x: number;
      y: number;
      sectionId: string;
      expectedHash?: string;
    }
  | { opId: string; kind: 'resize-card'; cardId: string; w: number; h: number; expectedHash?: string }
  | {
      opId: string;
      kind: 'archive-card';
      cardId: string;
      archiveSectionId: string;
      expectedHash?: string;
    }
  | { opId: string; kind: 'delete-card'; cardId: string; expectedHash?: string }
  | { opId: string; kind: 'create-section'; section: SceneSection }
  | { opId: string; kind: 'update-section'; sectionId: string; patch: SectionPatch; expectedHash?: string }
  | {
      opId: string;
      kind: 'delete-section';
      sectionId: string;
      expectedHash?: string;
      cardPolicy: 'reject-if-nonempty';
    }
  | {
      opId: string;
      kind: 'delete-section';
      sectionId: string;
      expectedHash?: string;
      cardPolicy: 'move-to';
      moveToSectionId: string;
    }
  | { opId: string; kind: 'create-edge'; edge: SceneEdge }
  | { opId: string; kind: 'update-edge'; edgeId: string; patch: EdgePatch; expectedHash?: string }
  | { opId: string; kind: 'delete-edge'; edgeId: string; expectedHash?: string };

export type CanvasChangeSet = {
  changeSetId: string;
  boardId: string;
  createdAt: number;
  actor: Actor;
  /** Optimistic concurrency: both halves must match the board at apply time. */
  base: { schemaVersion: 2; revision: number; sceneHash: string };
  ops: CanvasOp[];
  /** Filled by `prepareChangeSet`; one intent per op, same order. */
  intentIds?: string[];
  provenance: {
    sources: string[];
    evidence: string[];
    reasoning?: string;
    briefId?: string;
  };
  risk: MutationRisk;
  approval: {
    mode: ApprovalMode;
    required: boolean;
    approvedBy?: Actor;
    approvedAt?: number;
    /** Binds the canonical payload; recomputed and compared before writing. */
    approvalHash?: string;
  };
  validation: {
    ok: boolean;
    errors: ValidationError[];
    nextSceneHash?: string;
  };
  status: ChangeSetStatus;
  appliedAt?: number;
  undoneAt?: number;
  /** Points at the pre-apply snapshot; undo restores it instead of inverting ops. */
  historyRef?: string;
};

export type SceneState = { scene: BoardScene; revision: number };

/* ---------- hashes ---------- */

/** Excludes `updated`: it is a save timestamp, not content. Two boards with the
    same objects at different write times are the same board for concurrency. */
export function sceneHash(scene: BoardScene): string {
  return hashOf({
    version: scene.version,
    id: scene.id,
    name: scene.name,
    sections: scene.sections,
    cards: scene.cards,
    edges: scene.edges,
  });
}

export function cardHash(card: SceneCard): string {
  return hashOf(card);
}

export function sectionHash(section: SceneSection): string {
  return hashOf(section);
}

export function edgeHash(edge: SceneEdge): string {
  return hashOf(edge);
}

/** The binding an approval is keyed by. Deliberately excludes `status`,
    `approval` and `validation`: those are outcomes, not the payload. */
export function approvalHashOf(changeSet: CanvasChangeSet, nextSceneHash: string): string {
  return hashOf({
    changeSetId: changeSet.changeSetId,
    boardId: changeSet.boardId,
    base: changeSet.base,
    ops: changeSet.ops,
    provenance: changeSet.provenance,
    risk: changeSet.risk,
    nextSceneHash,
  });
}

/* ---------- op → mutation ---------- */

const MUTATION_OP: Record<CanvasOp['kind'], MutationOp> = {
  'create-card': 'create',
  'update-card': 'update',
  'move-card': 'organize',
  'resize-card': 'update',
  'archive-card': 'archive',
  'delete-card': 'delete',
  'create-section': 'create',
  'update-section': 'update',
  'delete-section': 'delete',
  'create-edge': 'relate',
  'update-edge': 'relate',
  'delete-edge': 'delete',
};

export function mutationOpOf(kind: CanvasOp['kind']): MutationOp {
  return MUTATION_OP[kind];
}

/* ---------- shape ---------- */

const CARD_PATCH_KEYS: ReadonlySet<string> = new Set(['title', 'eyebrow', 'lines', 'color', 'folded', 'ref']);
const SECTION_PATCH_KEYS: ReadonlySet<string> = new Set(['title', 'color', 'collapsed']);
const EDGE_PATCH_KEYS: ReadonlySet<string> = new Set([
  'from',
  'to',
  'fromSide',
  'toSide',
  'shape',
  'direction',
  'label',
  'bend',
]);
const SIDES = ['t', 'r', 'b', 'l'] as const;
const SHAPES = ['curve', 'ortho'] as const;
const DIRECTIONS = ['none', 'one', 'both'] as const;

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkShape(changeSet: CanvasChangeSet): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!changeSet.changeSetId) errors.push({ code: 'invalid-shape', message: 'changeSetId is required' });
  if (!changeSet.boardId) errors.push({ code: 'invalid-shape', message: 'boardId is required' });
  if (!Array.isArray(changeSet.ops) || changeSet.ops.length === 0) {
    errors.push({ code: 'invalid-shape', message: 'a change set needs at least one op' });
    return errors;
  }
  const opIds = new Set<string>();
  for (const op of changeSet.ops) {
    if (!op || typeof op.opId !== 'string' || !op.opId) {
      errors.push({ code: 'invalid-shape', message: 'every op needs an opId' });
      continue;
    }
    if (opIds.has(op.opId)) {
      errors.push({ code: 'duplicate-id', opId: op.opId, message: `opId "${op.opId}" appears twice` });
    }
    opIds.add(op.opId);
    if (!Object.hasOwn(MUTATION_OP, op.kind)) {
      errors.push({ code: 'invalid-shape', opId: op.opId, message: `unknown op kind "${String(op.kind)}"` });
    }
  }
  if (changeSet.intentIds && changeSet.intentIds.length !== changeSet.ops.length) {
    errors.push({ code: 'invalid-shape', message: 'intentIds must be one per op' });
  }
  return errors;
}

/* ---------- geometry ---------- */

function geometryProblem(rect: { x: number; y: number; w: number; h: number }, kind: 'card' | 'section'): string | null {
  if (
    !isFiniteNumber(rect.x) ||
    !isFiniteNumber(rect.y) ||
    !isFiniteNumber(rect.w) ||
    !isFiniteNumber(rect.h)
  ) {
    return 'geometry must be finite numbers';
  }
  if (kind === 'card') {
    if (rect.w < CARD_MIN_W) return `card width below ${CARD_MIN_W}`;
    if (rect.h !== 0 && rect.h < CARD_MIN_H) return `card height must be 0 (auto) or at least ${CARD_MIN_H}`;
    return null;
  }
  if (rect.w < SECTION_MIN_W) return `section width below ${SECTION_MIN_W}`;
  if (rect.h < SECTION_MIN_H) return `section height below ${SECTION_MIN_H}`;
  return null;
}

/* ---------- applying ---------- */

type Draft = { sections: SceneSection[]; cards: SceneCard[]; edges: SceneEdge[] };

type Transition = {
  op: CanvasOp;
  mutationOp: MutationOp;
  target?: { kind: string; id?: string };
  before?: unknown;
  after: unknown;
};

type ApplyResult = { scene: BoardScene; errors: ValidationError[]; transitions: Transition[] };

function findCard(draft: Draft, id: string): SceneCard | undefined {
  return draft.cards.find((card) => card.id === id);
}

function findSection(draft: Draft, id: string): SceneSection | undefined {
  return draft.sections.find((section) => section.id === id);
}

function findEdge(draft: Draft, id: string): SceneEdge | undefined {
  return draft.edges.find((edge) => edge.id === id);
}

function expectTarget(
  errors: ValidationError[],
  opId: string,
  expected: string | undefined,
  actual: string,
  label: string,
): boolean {
  if (expected === undefined || expected === actual) return true;
  errors.push({ code: 'target-changed', opId, message: `${label} changed since this op was written` });
  return false;
}

function checkCardPatch(patch: Record<string, unknown>): string | null {
  for (const key of Object.keys(patch)) {
    if (!CARD_PATCH_KEYS.has(key)) return `update-card may not change "${key}"; use move-card or resize-card`;
  }
  if (patch.title !== undefined && typeof patch.title !== 'string') return 'title must be a string';
  if (patch.eyebrow !== undefined && typeof patch.eyebrow !== 'string') return 'eyebrow must be a string';
  if (patch.ref !== undefined && typeof patch.ref !== 'string') return 'ref must be a string';
  if (patch.folded !== undefined && typeof patch.folded !== 'boolean') return 'folded must be a boolean';
  if (patch.color !== undefined && !isCardColor(patch.color)) return 'color is not a card colour';
  if (patch.lines !== undefined) {
    if (!Array.isArray(patch.lines) || patch.lines.some((line) => typeof line !== 'string')) {
      return 'lines must be an array of strings';
    }
  }
  return null;
}

function checkSectionPatch(patch: Record<string, unknown>): string | null {
  for (const key of Object.keys(patch)) {
    if (!SECTION_PATCH_KEYS.has(key)) return `update-section may not change "${key}"`;
  }
  if (patch.title !== undefined && typeof patch.title !== 'string') return 'title must be a string';
  if (patch.color !== undefined && !isCardColor(patch.color)) return 'color is not a card colour';
  if (patch.collapsed !== undefined && typeof patch.collapsed !== 'boolean') return 'collapsed must be a boolean';
  return null;
}

function checkEdgePatch(patch: Record<string, unknown>): string | null {
  for (const key of Object.keys(patch)) {
    if (!EDGE_PATCH_KEYS.has(key)) return `update-edge may not change "${key}"`;
  }
  if (patch.from !== undefined && typeof patch.from !== 'string') return 'from must be a card id';
  if (patch.to !== undefined && typeof patch.to !== 'string') return 'to must be a card id';
  if (patch.fromSide !== undefined && !oneOf(SIDES, patch.fromSide)) return 'fromSide is not a side';
  if (patch.toSide !== undefined && !oneOf(SIDES, patch.toSide)) return 'toSide is not a side';
  if (patch.shape !== undefined && !oneOf(SHAPES, patch.shape)) return 'shape must be curve or ortho';
  if (patch.direction !== undefined && !oneOf(DIRECTIONS, patch.direction)) {
    return 'direction must be none, one or both';
  }
  if (patch.label !== undefined && typeof patch.label !== 'string') return 'label must be a string';
  if (patch.bend !== undefined) {
    const bend = patch.bend as { x?: unknown; y?: unknown } | null;
    if (!bend || !isFiniteNumber(bend.x) || !isFiniteNumber(bend.y)) return 'bend must be { x, y }';
  }
  return null;
}

function createCardProblem(card: SceneCard, draft: Draft): { code: ValidationError['code']; message: string } | null {
  if (!card || typeof card.id !== 'string' || !card.id) return { code: 'invalid-shape', message: 'card.id is required' };
  if (findCard(draft, card.id)) return { code: 'duplicate-id', message: `card "${card.id}" already exists` };
  if (typeof card.sectionId !== 'string' || !findSection(draft, card.sectionId)) {
    return { code: 'unknown-target', message: `card "${card.id}" points at a missing section` };
  }
  if (typeof card.title !== 'string' || typeof card.eyebrow !== 'string') {
    return { code: 'invalid-shape', message: `card "${card.id}" needs a title and an eyebrow` };
  }
  if (!Array.isArray(card.lines) || card.lines.some((line) => typeof line !== 'string')) {
    return { code: 'invalid-shape', message: `card "${card.id}" lines must be strings` };
  }
  if (!isCardColor(card.color)) return { code: 'invalid-shape', message: `card "${card.id}" has no valid colour` };
  const geometry = geometryProblem(card, 'card');
  return geometry ? { code: 'invalid-geometry', message: `card "${card.id}": ${geometry}` } : null;
}

function createSectionProblem(
  section: SceneSection,
  draft: Draft,
): { code: ValidationError['code']; message: string } | null {
  if (!section || typeof section.id !== 'string' || !section.id) {
    return { code: 'invalid-shape', message: 'section.id is required' };
  }
  if (findSection(draft, section.id)) return { code: 'duplicate-id', message: `section "${section.id}" already exists` };
  if (typeof section.title !== 'string') return { code: 'invalid-shape', message: `section "${section.id}" needs a title` };
  if (!isCardColor(section.color)) return { code: 'invalid-shape', message: `section "${section.id}" has no valid colour` };
  const geometry = geometryProblem(section, 'section');
  return geometry ? { code: 'invalid-geometry', message: `section "${section.id}": ${geometry}` } : null;
}

function createEdgeProblem(edge: SceneEdge, draft: Draft): { code: ValidationError['code']; message: string } | null {
  if (!edge || typeof edge.id !== 'string' || !edge.id) return { code: 'invalid-shape', message: 'edge.id is required' };
  if (findEdge(draft, edge.id)) return { code: 'duplicate-id', message: `edge "${edge.id}" already exists` };
  if (!findCard(draft, edge.from) || !findCard(draft, edge.to)) {
    return { code: 'dangling-edge', message: `edge "${edge.id}" needs both endpoints to be cards` };
  }
  if (edge.from === edge.to) {
    return { code: 'invalid-shape', message: `edge "${edge.id}" links a card to itself` };
  }
  if (!oneOf(SIDES, edge.fromSide) || !oneOf(SIDES, edge.toSide)) {
    return { code: 'invalid-shape', message: `edge "${edge.id}" has an invalid side` };
  }
  if (!oneOf(SHAPES, edge.shape) || !oneOf(DIRECTIONS, edge.direction)) {
    return { code: 'invalid-shape', message: `edge "${edge.id}" has an invalid shape or direction` };
  }
  return null;
}

function replaceCard(draft: Draft, next: SceneCard): void {
  draft.cards = draft.cards.map((card) => (card.id === next.id ? next : card));
}

function applyOne(draft: Draft, op: CanvasOp, errors: ValidationError[], transitions: Transition[]): void {
  switch (op.kind) {
    case 'create-card': {
      const problem = createCardProblem(op.card, draft);
      if (problem) {
        errors.push({ ...problem, opId: op.opId });
        return;
      }
      draft.cards = [...draft.cards, op.card];
      transitions.push({ op, mutationOp: 'create', target: { kind: 'card', id: op.card.id }, after: op.card });
      return;
    }
    case 'update-card': {
      const card = findCard(draft, op.cardId);
      if (!card) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `card "${op.cardId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, cardHash(card), `card "${op.cardId}"`)) return;
      const patch = op.patch as Record<string, unknown>;
      const problem = checkCardPatch(patch);
      if (problem) {
        errors.push({ code: 'invalid-patch', opId: op.opId, message: problem });
        return;
      }
      const next: SceneCard = { ...card, ...op.patch };
      replaceCard(draft, next);
      transitions.push({
        op,
        mutationOp: 'update',
        target: { kind: 'card', id: card.id },
        before: card,
        after: next,
      });
      return;
    }
    case 'move-card': {
      const card = findCard(draft, op.cardId);
      if (!card) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `card "${op.cardId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, cardHash(card), `card "${op.cardId}"`)) return;
      if (!findSection(draft, op.sectionId)) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `section "${op.sectionId}" does not exist` });
        return;
      }
      if (!isFiniteNumber(op.x) || !isFiniteNumber(op.y)) {
        errors.push({ code: 'invalid-geometry', opId: op.opId, message: 'move-card needs finite x and y' });
        return;
      }
      const next: SceneCard = { ...card, x: op.x, y: op.y, sectionId: op.sectionId };
      replaceCard(draft, next);
      transitions.push({
        op,
        mutationOp: 'organize',
        target: { kind: 'card', id: card.id },
        before: card,
        after: next,
      });
      return;
    }
    case 'resize-card': {
      const card = findCard(draft, op.cardId);
      if (!card) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `card "${op.cardId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, cardHash(card), `card "${op.cardId}"`)) return;
      const geometry = geometryProblem({ x: card.x, y: card.y, w: op.w, h: op.h }, 'card');
      if (geometry) {
        errors.push({ code: 'invalid-geometry', opId: op.opId, message: geometry });
        return;
      }
      const next: SceneCard = { ...card, w: op.w, h: op.h };
      replaceCard(draft, next);
      transitions.push({
        op,
        mutationOp: 'update',
        target: { kind: 'card', id: card.id },
        before: card,
        after: next,
      });
      return;
    }
    case 'archive-card': {
      const card = findCard(draft, op.cardId);
      if (!card) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `card "${op.cardId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, cardHash(card), `card "${op.cardId}"`)) return;
      if (!findSection(draft, op.archiveSectionId)) {
        errors.push({
          code: 'unknown-target',
          opId: op.opId,
          message: `archive section "${op.archiveSectionId}" does not exist`,
        });
        return;
      }
      // v0: archive is a reversible display state — move and fold. A card that
      // later needs search, retention or filtering gets a real `archivedAt`.
      const next: SceneCard = { ...card, sectionId: op.archiveSectionId, folded: true };
      replaceCard(draft, next);
      transitions.push({
        op,
        mutationOp: 'archive',
        target: { kind: 'card', id: card.id },
        before: card,
        after: next,
      });
      return;
    }
    case 'delete-card': {
      const card = findCard(draft, op.cardId);
      if (!card) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `card "${op.cardId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, cardHash(card), `card "${op.cardId}"`)) return;
      draft.cards = draft.cards.filter((entry) => entry.id !== card.id);
      transitions.push({
        op,
        mutationOp: 'delete',
        target: { kind: 'card', id: card.id },
        before: card,
        after: null,
      });
      return;
    }
    case 'create-section': {
      const problem = createSectionProblem(op.section, draft);
      if (problem) {
        errors.push({ ...problem, opId: op.opId });
        return;
      }
      draft.sections = [...draft.sections, op.section];
      transitions.push({
        op,
        mutationOp: 'create',
        target: { kind: 'section', id: op.section.id },
        after: op.section,
      });
      return;
    }
    case 'update-section': {
      const section = findSection(draft, op.sectionId);
      if (!section) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `section "${op.sectionId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, sectionHash(section), `section "${op.sectionId}"`)) return;
      const problem = checkSectionPatch(op.patch as Record<string, unknown>);
      if (problem) {
        errors.push({ code: 'invalid-patch', opId: op.opId, message: problem });
        return;
      }
      const next: SceneSection = { ...section, ...op.patch };
      draft.sections = draft.sections.map((entry) => (entry.id === next.id ? next : entry));
      transitions.push({
        op,
        mutationOp: 'update',
        target: { kind: 'section', id: section.id },
        before: section,
        after: next,
      });
      return;
    }
    case 'delete-section': {
      const section = findSection(draft, op.sectionId);
      if (!section) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `section "${op.sectionId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, sectionHash(section), `section "${op.sectionId}"`)) return;
      const occupants = draft.cards.filter((card) => card.sectionId === section.id);
      if (op.cardPolicy === 'reject-if-nonempty') {
        if (occupants.length > 0) {
          errors.push({
            code: 'section-mismatch',
            opId: op.opId,
            message: `section "${section.id}" still holds ${occupants.length} card(s); v0 does not cascade`,
          });
          return;
        }
      } else {
        if (op.moveToSectionId === section.id || !findSection(draft, op.moveToSectionId)) {
          errors.push({
            code: 'unknown-target',
            opId: op.opId,
            message: `move-to target "${op.moveToSectionId}" must be another existing section`,
          });
          return;
        }
        draft.cards = draft.cards.map((card) =>
          card.sectionId === section.id ? { ...card, sectionId: op.moveToSectionId } : card,
        );
      }
      draft.sections = draft.sections.filter((entry) => entry.id !== section.id);
      transitions.push({
        op,
        mutationOp: 'delete',
        target: { kind: 'section', id: section.id },
        before: section,
        after: null,
      });
      return;
    }
    case 'create-edge': {
      const problem = createEdgeProblem(op.edge, draft);
      if (problem) {
        errors.push({ ...problem, opId: op.opId });
        return;
      }
      draft.edges = [...draft.edges, op.edge];
      transitions.push({ op, mutationOp: 'relate', target: { kind: 'edge', id: op.edge.id }, after: op.edge });
      return;
    }
    case 'update-edge': {
      const edge = findEdge(draft, op.edgeId);
      if (!edge) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `edge "${op.edgeId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, edgeHash(edge), `edge "${op.edgeId}"`)) return;
      const problem = checkEdgePatch(op.patch as Record<string, unknown>);
      if (problem) {
        errors.push({ code: 'invalid-patch', opId: op.opId, message: problem });
        return;
      }
      const next: SceneEdge = { ...edge, ...op.patch };
      if (!findCard(draft, next.from) || !findCard(draft, next.to)) {
        errors.push({ code: 'dangling-edge', opId: op.opId, message: `edge "${edge.id}" would lose an endpoint` });
        return;
      }
      if (next.from === next.to) {
        errors.push({ code: 'invalid-shape', opId: op.opId, message: `edge "${edge.id}" would link a card to itself` });
        return;
      }
      draft.edges = draft.edges.map((entry) => (entry.id === edge.id ? next : entry));
      transitions.push({
        op,
        mutationOp: 'relate',
        target: { kind: 'edge', id: edge.id },
        before: edge,
        after: next,
      });
      return;
    }
    case 'delete-edge': {
      const edge = findEdge(draft, op.edgeId);
      if (!edge) {
        errors.push({ code: 'unknown-target', opId: op.opId, message: `edge "${op.edgeId}" does not exist` });
        return;
      }
      if (!expectTarget(errors, op.opId, op.expectedHash, edgeHash(edge), `edge "${op.edgeId}"`)) return;
      draft.edges = draft.edges.filter((entry) => entry.id !== edge.id);
      transitions.push({
        op,
        mutationOp: 'delete',
        target: { kind: 'edge', id: edge.id },
        before: edge,
        after: null,
      });
      return;
    }
  }
}

function checkScene(scene: Draft): ValidationError[] {
  const errors: ValidationError[] = [];
  const sectionIds = new Set(scene.sections.map((section) => section.id));
  const cardIds = new Set(scene.cards.map((card) => card.id));
  const edgeIds = new Set(scene.edges.map((edge) => edge.id));

  if (sectionIds.size !== scene.sections.length) {
    errors.push({ code: 'duplicate-id', message: 'two sections share an id' });
  }
  if (cardIds.size !== scene.cards.length) {
    errors.push({ code: 'duplicate-id', message: 'two cards share an id' });
  }
  if (edgeIds.size !== scene.edges.length) {
    errors.push({ code: 'duplicate-id', message: 'two edges share an id' });
  }

  for (const section of scene.sections) {
    const geometry = geometryProblem(section, 'section');
    if (geometry) errors.push({ code: 'invalid-geometry', message: `section "${section.id}": ${geometry}` });
  }
  for (const card of scene.cards) {
    if (!sectionIds.has(card.sectionId)) {
      errors.push({
        code: 'unknown-target',
        message: `card "${card.id}" sits in missing section "${card.sectionId}"`,
      });
    }
    const geometry = geometryProblem(card, 'card');
    if (geometry) errors.push({ code: 'invalid-geometry', message: `card "${card.id}": ${geometry}` });
  }
  for (const edge of scene.edges) {
    if (!cardIds.has(edge.from) || !cardIds.has(edge.to)) {
      errors.push({ code: 'dangling-edge', message: `edge "${edge.id}" has a missing endpoint` });
    }
    if (edge.from === edge.to) {
      errors.push({ code: 'invalid-shape', message: `edge "${edge.id}" links a card to itself` });
    }
  }
  return errors;
}

function applyOps(scene: BoardScene, ops: CanvasOp[]): ApplyResult {
  const draft: Draft = { sections: [...scene.sections], cards: [...scene.cards], edges: [...scene.edges] };
  const errors: ValidationError[] = [];
  const transitions: Transition[] = [];
  for (const op of ops) applyOne(draft, op, errors, transitions);
  const next: BoardScene = { ...scene, sections: draft.sections, cards: draft.cards, edges: draft.edges };
  return { scene: next, errors: errors.length > 0 ? errors : checkScene(draft), transitions };
}

/* ---------- planning ---------- */

export type PreparedChangeSet = {
  changeSet: CanvasChangeSet;
  intents: MutationIntent[];
  nextScene: BoardScene;
  nextSceneHash: string;
  approvalHash: string;
};

export type PrepareResult =
  | { ok: true; prepared: PreparedChangeSet }
  | { ok: false; status: 'stale' | 'withheld'; errors: ValidationError[] };

function withheld(errors: ValidationError[]): PrepareResult {
  return { ok: false, status: 'withheld', errors };
}

function riskOfOps(ops: CanvasOp[]): MutationRisk {
  let risk: MutationRisk = 'low';
  for (const op of ops) {
    const next = riskOf(mutationOpOf(op.kind));
    if (next === 'high' || (next === 'medium' && risk !== 'high')) risk = next;
  }
  return risk;
}

function intentFor(changeSet: CanvasChangeSet, transition: Transition): MutationIntent {
  const risk = riskOf(transition.mutationOp);
  return {
    intentId: `${changeSet.changeSetId}:${transition.op.opId}`,
    actor: changeSet.actor,
    op: transition.mutationOp,
    target: transition.target,
    before: transition.before,
    after: transition.after,
    provenance: {
      sources: changeSet.provenance.sources,
      evidence: changeSet.provenance.evidence,
      reasoning: changeSet.provenance.reasoning,
    },
    risk,
    requiresApproval: requiresApproval(risk),
    status: 'proposed',
  };
}

/**
 * Steps 1–7 of the apply algorithm: shape, base, ops, invariants, approval
 * class. Nothing is written; the caller gets a plan or the reasons it is
 * refused. A stale base is reported as `stale`, never retried here.
 */
export function prepareChangeSet(state: SceneState, changeSet: CanvasChangeSet): PrepareResult {
  const shape = checkShape(changeSet);
  if (shape.length > 0) return withheld(shape);

  if (changeSet.boardId !== state.scene.id) {
    return withheld([
      {
        code: 'cross-board',
        message: `change set targets board "${changeSet.boardId}", but this scene is "${state.scene.id}"`,
      },
    ]);
  }

  const currentHash = sceneHash(state.scene);
  if (
    changeSet.base.schemaVersion !== 2 ||
    changeSet.base.revision !== state.revision ||
    changeSet.base.sceneHash !== currentHash
  ) {
    return {
      ok: false,
      status: 'stale',
      errors: [
        {
          code: 'stale-base',
          message: `change set was written against revision ${changeSet.base.revision}; the board is at ${state.revision}`,
        },
      ],
    };
  }

  const applied = applyOps(state.scene, changeSet.ops);
  if (applied.errors.length > 0) return withheld(applied.errors);

  const nextSceneHash = sceneHash(applied.scene);
  if (nextSceneHash === currentHash) {
    return withheld([{ code: 'no-op', message: 'no op in this change set would change the board' }]);
  }

  const risk = riskOfOps(changeSet.ops);
  const mode: ApprovalMode = requiresApproval(risk) ? 'defer' : 'release';
  const intents = applied.transitions.map((transition) => intentFor(changeSet, transition));
  for (const intent of intents) {
    const check = validateIntent(intent);
    if (!check.ok) {
      return withheld([{ code: 'invalid-shape', message: `intent ${intent.intentId}: ${check.reason}` }]);
    }
  }

  const planned: CanvasChangeSet = {
    ...changeSet,
    risk,
    intentIds: intents.map((intent) => intent.intentId),
    approval: { ...changeSet.approval, mode, required: mode === 'defer' },
    validation: { ok: true, errors: [], nextSceneHash },
    status: mode === 'release' ? 'validated' : 'awaiting-approval',
  };

  return {
    ok: true,
    prepared: {
      changeSet: planned,
      intents,
      nextScene: applied.scene,
      nextSceneHash,
      approvalHash: approvalHashOf(planned, nextSceneHash),
    },
  };
}

/* ---------- committing ---------- */

export type CommitInput = {
  prepared: PreparedChangeSet;
  /** The board as it is now, not as it was when the change set was written. */
  state: SceneState;
  by: Actor;
  granted?: boolean;
  /** The hash the approver was shown; required when approval.required. */
  approvedHash?: string;
  /** Pass the board history to record the pre-apply snapshot for undo. */
  history?: History;
  label?: string;
  historyRef?: string;
  now?: number;
};

export type CommitResult =
  | { ok: true; changeSet: CanvasChangeSet; scene: BoardScene; history?: History; label?: string }
  | { ok: false; status: 'stale' | 'withheld'; errors: ValidationError[] };

/**
 * Steps 8–11: re-check the base, re-bind the payload, then apply in one go.
 * Every check happens before the scene is returned, so a failure leaves the
 * caller's board untouched.
 */
export function commitChangeSet(input: CommitInput): CommitResult {
  const { prepared, state, by, granted = false, approvedHash, history, label, historyRef, now = Date.now() } = input;

  if (
    prepared.changeSet.base.revision !== state.revision ||
    prepared.changeSet.base.sceneHash !== sceneHash(state.scene)
  ) {
    return {
      ok: false,
      status: 'stale',
      errors: [{ code: 'stale-base', message: 'the board moved after this change set was prepared' }],
    };
  }

  if (!canCommit(by, granted)) {
    return {
      ok: false,
      status: 'withheld',
      errors: [{ code: 'unauthorized', message: 'this actor holds no commit authority' }],
    };
  }

  // The plan is a value: verify the payload it claims to carry, not just its id.
  if (
    sceneHash(prepared.nextScene) !== prepared.nextSceneHash ||
    approvalHashOf(prepared.changeSet, prepared.nextSceneHash) !== prepared.approvalHash
  ) {
    return {
      ok: false,
      status: 'withheld',
      errors: [{ code: 'approval-mismatch', message: 'the prepared change set was altered before commit' }],
    };
  }

  const approval = prepared.changeSet.approval;
  if (approval.required && approvedHash !== prepared.approvalHash) {
    return {
      ok: false,
      status: 'withheld',
      errors: [
        { code: 'approval-mismatch', message: 'the approval does not match the change set the user was shown' },
      ],
    };
  }

  const applied: CanvasChangeSet = {
    ...prepared.changeSet,
    status: 'applied',
    appliedAt: now,
    historyRef: historyRef ?? prepared.changeSet.historyRef,
    approval: {
      ...approval,
      approvalHash: prepared.approvalHash,
      ...(approval.required ? { approvedBy: by, approvedAt: now } : {}),
    },
  };

  return {
    ok: true,
    changeSet: applied,
    scene: prepared.nextScene,
    history: history ? pushHistory(history, state.scene, label ?? `Change set ${applied.changeSetId}`) : undefined,
    label,
  };
}
