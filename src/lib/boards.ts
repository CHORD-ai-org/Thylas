/**
 * Boards API contract (shared by the route and the client). One document per
 * board: the scene travels whole, and `version` is the only thing that has to
 * agree. Geometry is the client's authority — the server keeps the scene
 * opaque and bounded, never recomputed.
 */
import type { SessionErrorKind } from './session.ts';

export const BOARDS_PATH = '/api/boards';
/** A 2 MB scene is ~5,000 cards; past that the answer is a different product. */
export const BOARD_SCENE_MAX_BYTES = 2_000_000;
/** Revisions kept per board for recovery. */
export const BOARD_VERSIONS_KEPT = 20;

export type BoardErrorKind = SessionErrorKind | 'not_configured' | 'not_found' | 'invalid';
export type BoardFailure = { ok: false; error: { kind: BoardErrorKind; message: string } };

export function boardFailure(kind: BoardErrorKind, message: string): BoardFailure {
  return { ok: false, error: { kind, message } };
}

export function statusForBoard(kind: BoardErrorKind): number {
  switch (kind) {
    case 'unauthorized':
      return 401;
    case 'forbidden':
      return 403;
    case 'not_found':
      return 404;
    case 'not_configured':
      return 503;
    default:
      return 422;
  }
}

export type SceneCounts = { cards: number; sections: number; edges: number };

export type BoardSummary = {
  id: string;
  workspaceId: string;
  name: string;
  version: number;
  updatedAt: string;
  counts: SceneCounts;
};

export type BoardListBody = { ok: true; boards: BoardSummary[] };
export type BoardGetBody = { ok: true; board: BoardSummary; scene: unknown };
export type BoardPutBody = { ok: true; version: number; updatedAt: string };
export type BoardCreateBody = { ok: true; board: BoardSummary };
export type BoardDeleteBody = { ok: true; id: string };

export type BoardPutConflict = {
  ok: false;
  error: { kind: 'conflict'; message: string };
  version: number;
  scene: unknown;
};

/** Structure only: an object with the three arrays the client always sends. */
export function isSceneShaped(value: unknown): value is {
  version?: number;
  sections: unknown[];
  cards: unknown[];
  edges: unknown[];
} {
  if (!value || typeof value !== 'object') return false;
  const raw = value as { sections?: unknown; cards?: unknown; edges?: unknown };
  return Array.isArray(raw.sections) && Array.isArray(raw.cards) && Array.isArray(raw.edges);
}

export function countScene(scene: unknown): SceneCounts {
  const shaped = isSceneShaped(scene) ? scene : { cards: [], sections: [], edges: [] };
  return { cards: shaped.cards.length, sections: shaped.sections.length, edges: shaped.edges.length };
}

/** Name is derived from the scene so the list and the board cannot disagree. */
export function sceneName(scene: unknown, fallback = 'Board'): string {
  const name = (scene as { name?: unknown } | null)?.name;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : fallback;
}
