/// <reference types="node" />
/**
 * Coworker Avatar Pipeline API (v3.0).
 *
 * Routes:
 * - GET  /api/coworkers/avatar/status          -> provider configuration honesty
 * - POST /api/coworkers/:id/avatar/generate    -> style-locked AI candidate portraits (B1 auth)
 * - PUT  /api/coworkers/:id/avatar             -> validate magic bytes + store portrait locally (B1 auth)
 * - GET  /api/coworkers/:id/avatar/:filename   -> serve immutable local avatar asset
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AVATAR_AI_STYLES,
  AVATAR_HUES,
  AVATAR_STATUS_PATH,
  type AvatarAiStyle,
  type AvatarHue,
} from '../../src/lib/coworker-avatar.ts';
import { isSafeSegment } from '../../src/lib/files.ts';
import { sessionFailure, statusForSession } from '../../src/lib/session.ts';
import {
  generateAvatarCandidates,
  resolveAvatarPipelineStatus,
  type FetchLike,
} from '../ai/avatar-pipeline.ts';
import type { ServerConfig } from '../config.ts';
import { readJsonBody, sendJson } from '../http.ts';
import type { SessionSource } from '../session/source.ts';

export type CoworkerAvatarRouter = (
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
) => boolean;

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB raw image limit
const MAX_UPLOAD_JSON_BYTES = 3 * 1024 * 1024; // base64 overhead

type ImageFormat = { ext: 'png' | 'jpg' | 'webp'; mime: string };

/** Inspect real binary magic bytes so forged MIME headers cannot sneak in. */
function detectImageFormat(bytes: Buffer): ImageFormat | null {
  if (bytes.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function avatarDir(config: ServerConfig): string {
  const root = config.storageDir.trim() || join(process.cwd(), '.thylas-data');
  return resolve(root, 'avatars');
}

function isSafeFilename(name: string): boolean {
  return /^[a-zA-Z0-9._-]{4,120}$/.test(name) && !name.includes('..');
}

export function createCoworkerAvatarRouter(
  config: ServerConfig,
  sessionSource: SessionSource,
  fetchImpl: FetchLike = fetch,
): CoworkerAvatarRouter {
  return (req, res, path) => {
    const method = (req.method ?? 'GET').toUpperCase();

    if (path === AVATAR_STATUS_PATH) {
      if (method !== 'GET') {
        sendJson(res, 405, { ok: false, kind: 'contract', message: 'GET only on avatar status.' });
        return true;
      }
      sendJson(res, 200, { ok: true, ...resolveAvatarPipelineStatus(config) });
      return true;
    }

    const genMatch = /^\/api\/coworkers\/([^/]+)\/avatar\/generate$/.exec(path);
    const putMatch = /^\/api\/coworkers\/([^/]+)\/avatar$/.exec(path);
    const getMatch = genMatch ? null : /^\/api\/coworkers\/([^/]+)\/avatar\/([^/]+)$/.exec(path);

    if (!genMatch && !putMatch && !getMatch) return false;

    const run = async (): Promise<void> => {
      if (getMatch) {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, kind: 'contract', message: 'GET only on avatar asset.' });
          return;
        }
        const coworkerId = decodeURIComponent(getMatch[1]!);
        const filename = decodeURIComponent(getMatch[2]!);
        if (!isSafeSegment(coworkerId) || !isSafeFilename(filename) || !filename.startsWith(`${coworkerId}-`)) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Invalid avatar asset path.' });
          return;
        }
        const target = join(avatarDir(config), filename);
        try {
          const bytes = await readFile(target);
          const format = detectImageFormat(bytes);
          if (!format) {
            sendJson(res, 404, { ok: false, kind: 'not_found', message: 'Avatar asset invalid.' });
            return;
          }
          res.statusCode = 200;
          res.setHeader('content-type', format.mime);
          res.setHeader('content-length', bytes.length);
          res.setHeader('cache-control', 'public, max-age=31536000, immutable');
          res.end(bytes);
        } catch {
          sendJson(res, 404, { ok: false, kind: 'not_found', message: 'Avatar asset not found.' });
        }
        return;
      }

      // Write / Generate routes require an authenticated session (B1 order).
      const session = await sessionSource.read(req);
      if (!session) {
        sendJson(res, statusForSession('unauthorized'), sessionFailure('unauthorized', 'Sign in to continue.'));
        return;
      }

      if (genMatch) {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, kind: 'contract', message: 'POST only on avatar generate.' });
          return;
        }
        const coworkerId = decodeURIComponent(genMatch[1]!);
        if (!isSafeSegment(coworkerId)) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Invalid coworker id.' });
          return;
        }
        const body = await readJsonBody(req, 64 * 1024);
        if (!body.ok || typeof body.value !== 'object' || body.value === null) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Expected JSON body.' });
          return;
        }
        const b = body.value as Record<string, unknown>;
        const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : coworkerId;
        const style =
          typeof b.style === 'string' && AVATAR_AI_STYLES.includes(b.style as AvatarAiStyle)
            ? (b.style as AvatarAiStyle)
            : 'etched-ink';
        const hue =
          typeof b.hue === 'string' && AVATAR_HUES.includes(b.hue as AvatarHue)
            ? (b.hue as AvatarHue)
            : undefined;
        const result = await generateAvatarCandidates(
          config,
          {
            name,
            role: typeof b.role === 'string' ? b.role : undefined,
            description: typeof b.description === 'string' ? b.description : undefined,
            style,
            hue,
            color: typeof b.color === 'string' ? b.color : undefined,
            count: typeof b.count === 'number' ? b.count : 3,
          },
          fetchImpl,
        );
        if (!result.ok) {
          sendJson(res, result.kind === 'not_configured' ? 503 : 502, result);
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      if (putMatch) {
        if (method !== 'PUT') {
          sendJson(res, 405, { ok: false, kind: 'contract', message: 'PUT only on avatar commit.' });
          return;
        }
        const coworkerId = decodeURIComponent(putMatch[1]!);
        if (!isSafeSegment(coworkerId)) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Invalid coworker id.' });
          return;
        }
        const body = await readJsonBody(req, MAX_UPLOAD_JSON_BYTES);
        if (!body.ok) {
          sendJson(res, body.reason === 'too_large' ? 413 : 400, {
            ok: false,
            kind: 'contract',
            message: body.reason === 'too_large' ? 'Avatar payload exceeds 2 MB cap.' : 'Invalid JSON payload.',
          });
          return;
        }
        const raw =
          typeof body.value === 'object' && body.value !== null
            ? (body.value as { dataUrl?: unknown }).dataUrl
            : undefined;
        if (typeof raw !== 'string') {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Expected { dataUrl }.' });
          return;
        }
        const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim());
        if (!match) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Supported image formats: PNG, JPEG, WebP.' });
          return;
        }
        const bytes = Buffer.from(match[2]!, 'base64');
        if (bytes.length > MAX_AVATAR_BYTES) {
          sendJson(res, 413, { ok: false, kind: 'contract', message: 'Avatar image exceeds 2 MB limit.' });
          return;
        }
        const format = detectImageFormat(bytes);
        if (!format) {
          sendJson(res, 400, { ok: false, kind: 'contract', message: 'Image binary header is invalid.' });
          return;
        }
        const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
        const filename = `${coworkerId}-${digest}.${format.ext}`;
        const dir = avatarDir(config);
        await mkdir(dir, { recursive: true });
        const target = join(dir, filename);
        const tmp = `${target}.tmp.${Date.now()}`;
        await writeFile(tmp, bytes);
        await rename(tmp, target);
        sendJson(res, 200, {
          ok: true,
          imageUrl: `/api/coworkers/${encodeURIComponent(coworkerId)}/avatar/${encodeURIComponent(filename)}`,
          bytes: bytes.length,
        });
      }
    };

    run().catch(() => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, kind: 'upstream', message: 'Avatar route failed.' });
      }
    });
    return true;
  };
}
