/// <reference types="node" />
/**
 * Boards API. Order: session → membership → write (D-056), same as files.
 *
 * One endpoint writes the whole scene (`PUT /api/boards/:id`) against a
 * `baseVersion`. A mismatch is a 409 carrying the server's scene, so the client
 * can offer "keep mine / take theirs / save a copy" instead of silently
 * overwriting somebody's layout.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { and, desc, eq, inArray, isNull, lte } from 'drizzle-orm';
import {
  BOARDS_PATH,
  BOARD_SCENE_MAX_BYTES,
  BOARD_VERSIONS_KEPT,
  boardFailure,
  countScene,
  isSceneShaped,
  sceneName,
  statusForBoard,
  type BoardErrorKind,
  type BoardSummary,
} from '../../src/lib/boards.ts';
import { sessionFailure, statusForSession, type SessionErrorKind, type SessionUser } from '../../src/lib/session.ts';
import { readJsonBody, sendJson } from '../http.ts';
import { boardVersions, boards } from '../persistence/schema.ts';
import type { ConversationDatabase } from '../persistence/client.ts';
import type { SessionSource } from '../session/source.ts';

export type BoardsRouter = (req: IncomingMessage, res: ServerResponse, path: string) => void;

type Row = typeof boards.$inferSelect;

const authFail = (res: ServerResponse, kind: SessionErrorKind, message: string): void => {
  sendJson(res, statusForSession(kind), sessionFailure(kind, message));
};

const fail = (res: ServerResponse, kind: BoardErrorKind, message: string): void => {
  sendJson(res, statusForBoard(kind), boardFailure(kind, message));
};

const isMember = (session: SessionUser, workspaceId: string): boolean =>
  session.workspaceIds.includes(workspaceId);

function toSummary(row: Row): BoardSummary {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    version: row.syncVersion,
    updatedAt: row.updatedAt.toISOString(),
    counts: countScene(row.scene),
  };
}

export function createBoardsRouter(
  db: ConversationDatabase | null,
  source: SessionSource,
): BoardsRouter {
  return (req, res, path) => {
    const method = (req.method ?? 'GET').toUpperCase();
    const tail = path.slice(BOARDS_PATH.length).replace(/^\//, '');
    const id = tail ? decodeURIComponent(tail) : '';

    const run = async (): Promise<void> => {
      const session = await source.read(req);
      if (!session) return authFail(res, 'unauthorized', 'Sign in to continue.');
      if (!db) return fail(res, 'not_configured', 'DATABASE_URL is needed for boards.');

      if (!id) {
        if (method === 'GET') {
          const wsId = new URL(req.url ?? '/', 'http://localhost').searchParams.get('wsId') ?? '';
          if (!wsId) return fail(res, 'invalid', 'A wsId is required to list boards.');
          if (!isMember(session, wsId)) return authFail(res, 'forbidden', 'This workspace is not in your memberships.');
          const rows = await db
            .select()
            .from(boards)
            .where(and(eq(boards.workspaceId, wsId), isNull(boards.archivedAt)))
            .orderBy(desc(boards.updatedAt))
            .limit(50);
          return sendJson(res, 200, { ok: true, boards: rows.map(toSummary) });
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          if (!body.ok) return fail(res, 'invalid', `The body could not be read (${body.reason}).`);
          const input = body.value as { id?: unknown; workspaceId?: unknown; scene?: unknown };
          const workspaceId = typeof input.workspaceId === 'string' ? input.workspaceId : '';
          if (!workspaceId) return fail(res, 'invalid', 'A workspaceId is required.');
          if (!isMember(session, workspaceId)) return authFail(res, 'forbidden', 'This workspace is not in your memberships.');
          if (!isSceneShaped(input.scene)) return fail(res, 'invalid', 'The scene needs sections, cards and edges.');
          const bytes = Buffer.byteLength(JSON.stringify(input.scene));
          if (bytes > BOARD_SCENE_MAX_BYTES) return fail(res, 'invalid', 'The scene is larger than 2 MB.');

          const boardId = typeof input.id === 'string' && input.id ? input.id : randomUUID();
          const [row] = await db
            .insert(boards)
            .values({
              id: boardId,
              workspaceId,
              name: sceneName(input.scene),
              scene: input.scene as Record<string, unknown>,
            })
            .onConflictDoNothing()
            .returning();
          if (!row) return fail(res, 'invalid', `A board with id ${boardId} already exists.`);
          return sendJson(res, 201, { ok: true, board: toSummary(row) });
        }
        return fail(res, 'invalid', `${method} is not supported on ${BOARDS_PATH}.`);
      }

      const [row] = await db
        .select()
        .from(boards)
        .where(and(eq(boards.id, id), isNull(boards.archivedAt)))
        .limit(1);
      if (!row) return fail(res, 'not_found', 'This board does not exist.');
      if (!isMember(session, row.workspaceId)) {
        return authFail(res, 'forbidden', 'This workspace is not in your memberships.');
      }

      if (method === 'GET') {
        return sendJson(res, 200, { ok: true, board: toSummary(row), scene: row.scene });
      }

      if (method === 'DELETE') {
        await db.update(boards).set({ archivedAt: new Date() }).where(eq(boards.id, id));
        return sendJson(res, 200, { ok: true, id });
      }

      if (method !== 'PUT') return fail(res, 'invalid', `${method} is not supported on ${BOARDS_PATH}/${id}.`);

      const body = await readJsonBody(req);
      if (!body.ok) return fail(res, 'invalid', `The body could not be read (${body.reason}).`);
      const input = body.value as { scene?: unknown; baseVersion?: unknown };
      if (!isSceneShaped(input.scene)) return fail(res, 'invalid', 'The scene needs sections, cards and edges.');
      const bytes = Buffer.byteLength(JSON.stringify(input.scene));
      if (bytes > BOARD_SCENE_MAX_BYTES) return fail(res, 'invalid', 'The scene is larger than 2 MB.');
      const baseVersion = typeof input.baseVersion === 'number' ? input.baseVersion : row.syncVersion;

      if (baseVersion !== row.syncVersion) {
        /* Not an error the client can retry: the caller must choose. */
        return sendJson(res, 409, {
          ok: false,
          error: { kind: 'conflict', message: 'This board was changed elsewhere.' },
          version: row.syncVersion,
          scene: row.scene,
        });
      }

      const version = row.syncVersion + 1;
      const [updated] = await db
        .update(boards)
        .set({
          scene: input.scene as Record<string, unknown>,
          name: sceneName(input.scene, row.name),
          syncVersion: version,
          updatedAt: new Date(),
        })
        .where(and(eq(boards.id, id), eq(boards.syncVersion, row.syncVersion)))
        .returning();
      if (!updated) {
        return sendJson(res, 409, {
          ok: false,
          error: { kind: 'conflict', message: 'This board was changed elsewhere.' },
          version: row.syncVersion,
          scene: row.scene,
        });
      }

      await db.insert(boardVersions).values({
        id: randomUUID(),
        boardId: id,
        version,
        scene: input.scene as Record<string, unknown>,
      });
      const stale = await db
        .select({ id: boardVersions.id })
        .from(boardVersions)
        .where(and(eq(boardVersions.boardId, id), lte(boardVersions.version, version - BOARD_VERSIONS_KEPT)));
      if (stale.length > 0) {
        await db.delete(boardVersions).where(inArray(boardVersions.id, stale.map((s) => s.id)));
      }

      return sendJson(res, 200, { ok: true, version, updatedAt: updated.updatedAt.toISOString() });
    };

    void run().catch((error: unknown) => {
      fail(res, 'invalid', error instanceof Error ? error.message : 'The board request failed.');
    });
  };
}
