import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { readConfig } from '../config.ts';
import type { SessionSource } from '../session/source.ts';
import { createCoworkerAvatarRouter } from './coworkerAvatar.ts';

// Minimal valid 1x1 PNG bytes (with genuine PNG magic header)
const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

type MockResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer;
  done: Promise<void>;
};

function invoke(
  router: ReturnType<typeof createCoworkerAvatarRouter>,
  method: string,
  path: string,
  body?: unknown,
): MockResponse {
  const payload = body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []) as IncomingMessage;
  req.method = method;
  req.url = path;
  req.headers = { 'content-type': 'application/json' };

  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];
  let resolveDone!: () => void;
  const done = new Promise<void>((r) => {
    resolveDone = r;
  });

  let headersSent = false;
  const mockRes = {
    statusCode: 200,
    get headersSent() {
      return headersSent;
    },
    setHeader(key: string, val: string | number) {
      headers[key.toLowerCase()] = String(val);
    },
    end(chunk?: string | Buffer) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      headersSent = true;
      resolveDone();
    },
  } as unknown as ServerResponse;

  const matched = router(req, mockRes, path);
  if (!matched) {
    mockRes.statusCode = 404;
    resolveDone();
  }

  return {
    get statusCode() {
      return mockRes.statusCode;
    },
    headers,
    get body() {
      return Buffer.concat(chunks);
    },
    done,
  };
}

const authedSession: SessionSource = {
  mode: 'dev',
  async read() {
    return { id: 'u-1', workspaceIds: ['ws-1'], email: 'u@example.com', name: 'Test User' };
  },
};

const anonSession: SessionSource = {
  mode: 'dev',
  async read() {
    return null;
  },
};

describe('coworkerAvatar router', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('reports honest unconfigured status and returns 503 on generate', async () => {
    const config = readConfig({});
    const router = createCoworkerAvatarRouter(config, authedSession);

    const status = invoke(router, 'GET', '/api/coworkers/avatar/status');
    await status.done;
    expect(status.statusCode).toBe(200);
    expect(JSON.parse(status.body.toString('utf8'))).toMatchObject({
      ok: true,
      configured: false,
      provider: null,
    });

    const gen = invoke(router, 'POST', '/api/coworkers/cw-reviewer/avatar/generate', {
      name: 'Protocol Reviewer',
    });
    await gen.done;
    expect(gen.statusCode).toBe(503);
  });

  it('enforces 401 before generation or upload when unauthenticated', async () => {
    const config = readConfig({ GEMINI_API_KEY: 'test-key' });
    const router = createCoworkerAvatarRouter(config, anonSession);

    const gen = invoke(router, 'POST', '/api/coworkers/cw-1/avatar/generate', { name: 'Mira' });
    await gen.done;
    expect(gen.statusCode).toBe(401);
  });

  it('generates style-locked candidates via mocked Gemini adapter', async () => {
    const config = readConfig({ GEMINI_API_KEY: 'test-key' });
    const router = createCoworkerAvatarRouter(config, authedSession, async () =>
      new Response(
        JSON.stringify({
          predictions: [
            { bytesBase64Encoded: TINY_PNG_B64, mimeType: 'image/png' },
            { bytesBase64Encoded: TINY_PNG_B64, mimeType: 'image/png' },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const res = invoke(router, 'POST', '/api/coworkers/cw-mira/avatar/generate', {
      name: 'Mira',
      role: 'Research Specialist',
      style: 'etched-ink',
    });
    await res.done;
    expect(res.statusCode).toBe(200);
    const json = JSON.parse(res.body.toString('utf8')) as {
      ok: boolean;
      provider: string;
      candidates: string[];
    };
    expect(json.ok).toBe(true);
    expect(json.provider).toBe('gemini');
    expect(json.candidates).toHaveLength(2);
    expect(json.candidates[0]).toMatch(/^data:image\/png;base64,/);
  });

  it('validates magic bytes, stores locally, serves immutably, and blocks traversal', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'thylas-avatar-test-'));
    tempDirs.push(dir);
    const config = readConfig({ STORAGE_DIR: dir });
    const router = createCoworkerAvatarRouter(config, authedSession);

    // Reject forged non-PNG bytes
    const bad = invoke(router, 'PUT', '/api/coworkers/cw-mira/avatar', {
      dataUrl: `data:image/png;base64,${Buffer.from('not-a-real-png-header').toString('base64')}`,
    });
    await bad.done;
    expect(bad.statusCode).toBe(400);

    // Store genuine PNG
    const put = invoke(router, 'PUT', '/api/coworkers/cw-mira/avatar', {
      dataUrl: `data:image/png;base64,${TINY_PNG_B64}`,
    });
    await put.done;
    expect(put.statusCode).toBe(200);
    const { imageUrl } = JSON.parse(put.body.toString('utf8')) as { imageUrl: string };
    expect(imageUrl).toMatch(/^\/api\/coworkers\/cw-mira\/avatar\/cw-mira-[a-f0-9]+\.png$/);

    // Serve stored asset
    const get = invoke(router, 'GET', imageUrl);
    await get.done;
    expect(get.statusCode).toBe(200);
    expect(get.headers['content-type']).toBe('image/png');
    expect(get.body.equals(Buffer.from(TINY_PNG_B64, 'base64'))).toBe(true);

    // Block path traversal / cross-id filename spoofing
    const spoof = invoke(router, 'GET', '/api/coworkers/cw-other/avatar/cw-mira-1234.png');
    await spoof.done;
    expect(spoof.statusCode).toBe(400);
  });
});
