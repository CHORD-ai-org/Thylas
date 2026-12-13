/// <reference types="node" />
/**
 * Boards API over real HTTP: session → membership → write, and the one rule
 * that matters for a document-shaped board — a stale `baseVersion` is a 409
 * carrying the server's scene, never a silent overwrite.
 */
import { PGlite } from '@electric-sql/pglite';
import { createServer, type Server } from 'node:http';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOARDS_PATH } from '../../src/lib/boards.ts';
import { SESSION_COOKIE } from '../../src/lib/session.ts';
import { readConfig } from '../config.ts';
import type { ConversationDatabase } from '../persistence/client.ts';
import { createSessionSource } from '../session/source.ts';
import { createBoardsRouter } from './boards.ts';

const MIGRATIONS = './server/persistence/migrations';
const DEV_COOKIE = `${SESSION_COOKIE}=dev:u-1:ws-1`;
const OTHER_COOKIE = `${SESSION_COOKIE}=dev:u-2:ws-2`;

let client: PGlite;
let server: Server;
let base: string;

const listen = (s: Server) => new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve));
const close = (s: Server) => new Promise<void>((resolve) => s.close(() => resolve()));
const portOf = (s: Server) => {
  const address = s.address();
  return typeof address === 'object' && address ? address.port : 0;
};

function call(method: string, path: string, body?: unknown, cookie = DEV_COOKIE): Promise<Response> {
  return fetch(`${base}${path}`, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const scene = (cards: number, name = 'Board') => ({
  version: 3,
  name,
  sections: [{ id: 's1', title: 'Section', x: 0, y: 0, w: 400, h: 300 }],
  cards: Array.from({ length: cards }, (_, i) => ({
    id: `c-${i}`,
    sectionId: 's1',
    x: i * 20,
    y: 0,
    w: 200,
    h: 60,
    title: `Card ${i}`,
  })),
  edges: [],
});

beforeAll(async () => {
  client = new PGlite();
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: MIGRATIONS });
  const router = createBoardsRouter(db as unknown as ConversationDatabase, createSessionSource(readConfig({})));
  server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    router(req, res, path);
  });
  await listen(server);
  base = `http://127.0.0.1:${portOf(server)}`;
}, 60_000);

afterAll(async () => {
  await close(server);
  await client.close();
});

describe('boards API over real HTTP', () => {
  it('refuses an anonymous caller', async () => {
    const plain = await fetch(`${base}${BOARDS_PATH}?wsId=ws-1`);
    expect(plain.status).toBe(401);
  });

  it('lists only member workspaces', async () => {
    const list = await call('GET', `${BOARDS_PATH}?wsId=ws-1`);
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({ ok: true, boards: [] });

    const forbidden = await call('GET', `${BOARDS_PATH}?wsId=ws-2`);
    expect(forbidden.status).toBe(403);

    const missing = await call('GET', BOARDS_PATH);
    expect(missing.status).toBe(422);
  });

  it('creates a board, then reads it back with its scene', async () => {
    const created = await call('POST', BOARDS_PATH, { id: 'b-1', workspaceId: 'ws-1', scene: scene(3, 'Lit review') });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { board: { version: number; counts: { cards: number }; name: string } };
    expect(body.board.version).toBe(0);
    expect(body.board.counts.cards).toBe(3);
    expect(body.board.name).toBe('Lit review');

    const read = await call('GET', `${BOARDS_PATH}/b-1`);
    expect(read.status).toBe(200);
    const readBody = (await read.json()) as { board: { version: number }; scene: { cards: unknown[] } };
    expect(readBody.board.version).toBe(0);
    expect(readBody.scene.cards).toHaveLength(3);
  });

  it('writes against a version and refuses a stale one with the server scene', async () => {
    const first = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: scene(4, 'Lit review'), baseVersion: 0 });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { version: number };
    expect(firstBody.version).toBe(1);

    const stale = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: scene(9, 'Mine'), baseVersion: 0 });
    expect(stale.status).toBe(409);
    const conflict = (await stale.json()) as { version: number; scene: { cards: unknown[] } };
    expect(conflict.version).toBe(1);
    expect(conflict.scene.cards).toHaveLength(4);

    const fresh = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: scene(5, 'Mine'), baseVersion: 1 });
    expect(fresh.status).toBe(200);
  });

  it('rejects a scene that is not shaped like a scene, and one over 2 MB', async () => {
    const shapeless = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: { cards: [] }, baseVersion: 2 });
    expect(shapeless.status).toBe(422);

    const huge = scene(1);
    (huge.cards[0] as { title: string }).title = 'x'.repeat(2_100_000);
    const tooBig = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: huge, baseVersion: 2 });
    expect(tooBig.status).toBe(422);
  });

  it('keeps boards inside their workspace', async () => {
    const peek = await call('GET', `${BOARDS_PATH}/b-1`, undefined, OTHER_COOKIE);
    expect(peek.status).toBe(403);
    const touch = await call('PUT', `${BOARDS_PATH}/b-1`, { scene: scene(1), baseVersion: 2 }, OTHER_COOKIE);
    expect(touch.status).toBe(403);
  });

  it('archives on delete and 404s afterwards', async () => {
    const removed = await call('DELETE', `${BOARDS_PATH}/b-1`);
    expect(removed.status).toBe(200);
    const after = await call('GET', `${BOARDS_PATH}/b-1`);
    expect(after.status).toBe(404);
    const list = await call('GET', `${BOARDS_PATH}?wsId=ws-1`);
    expect(((await list.json()) as { boards: unknown[] }).boards).toHaveLength(0);
  });
});
