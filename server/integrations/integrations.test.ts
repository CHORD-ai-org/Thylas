import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { readConfig } from '../config.ts';
import type { SessionSource } from '../session/source.ts';
import { decryptSecret, deriveKeyFromSecret, encryptSecret } from './crypto.ts';
import {
  computeCodeChallenge,
  decodeOAuthTx,
  encodeOAuthTx,
  generateCodeVerifier,
  safeReturnTo,
} from './oauth.ts';
import { createFileIntegrationStore, toPublicIntegration } from './store.ts';
import { createIntegrationsRouter } from '../routes/integrations.ts';
import type { FetchLike } from './googleCalendar.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'thylas-gcal-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

type MockRes = {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: string;
  headersSent: boolean;
  setHeader: (name: string, val: string | string[]) => void;
  end: (chunk?: string) => void;
};

function makeRes(): MockRes {
  const res: MockRes = {
    statusCode: 200,
    headers: {},
    body: '',
    headersSent: false,
    setHeader(name, val) {
      res.headers[name.toLowerCase()] = val;
    },
    end(chunk) {
      if (chunk) res.body += chunk;
      res.headersSent = true;
    },
  };
  return res;
}

function makeReq(opts: {
  method?: string;
  url: string;
  cookie?: string;
  host?: string;
}): IncomingMessage {
  return {
    method: opts.method ?? 'GET',
    url: opts.url,
    headers: {
      host: opts.host ?? 'localhost:5175',
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
    },
    socket: {},
  } as unknown as IncomingMessage;
}

async function invoke(
  router: ReturnType<typeof createIntegrationsRouter>,
  opts: { method?: string; url: string; cookie?: string; host?: string },
): Promise<MockRes> {
  const req = makeReq(opts);
  const res = makeRes();
  const path = new URL(opts.url, 'http://localhost').pathname;
  router(req, res as unknown as ServerResponse, path);
  await new Promise((r) => setTimeout(r, 15));
  return res;
}

describe('integrations crypto & encrypted file store', () => {
  it('encrypts and decrypts with AES-256-GCM and rejects tampered ciphertext or wrong key', () => {
    const key = deriveKeyFromSecret('test-master-secret');
    const otherKey = deriveKeyFromSecret('different-secret');
    const a = encryptSecret('secret-refresh-token', key);
    const b = encryptSecret('secret-refresh-token', key);

    expect(a.iv).not.toBe(b.iv);
    expect(decryptSecret(a, key)).toBe('secret-refresh-token');
    expect(() => decryptSecret(a, otherKey)).toThrow();
    expect(() => decryptSecret({ ...a, data: `${a.data}x` }, key)).toThrow();
  });

  it('persists encrypted tokens to disk without plaintext leaks and isolates owners', () => {
    const dir = makeTempDir();
    const store = createFileIntegrationStore(dir, 'unit-test-key-32');
    const now = '2026-12-26T00:00:00.000Z';

    store.upsert('alice', {
      id: 'live-gcal-1',
      ownerId: 'alice',
      appId: 'app-gcal',
      account: 'alice@example.com',
      scope: 'personal',
      owner: 'Alice',
      status: 'connected',
      granted: ['events-read'],
      rawScopes: ['https://www.googleapis.com/auth/calendar.readonly'],
      connectedAt: now,
      updatedAt: now,
      activity: [{ at: now, text: 'Connected' }],
      tokens: {
        accessToken: 'ya29.super-secret-access',
        refreshToken: '1//super-secret-refresh',
        expiresAt: Date.now() + 3600_000,
        tokenType: 'Bearer',
        scope: 'https://www.googleapis.com/auth/calendar.readonly',
      },
    });

    const rawFile = readFileSync(join(dir, 'alice.json'), 'utf8');
    expect(rawFile).not.toContain('ya29.super-secret-access');
    expect(rawFile).not.toContain('1//super-secret-refresh');

    // Tenant isolation
    expect(store.list('bob')).toEqual([]);
    const loaded = store.get('alice', 'live-gcal-1');
    expect(loaded?.tokens.refreshToken).toBe('1//super-secret-refresh');

    // Public projection strips tokens
    const pub = toPublicIntegration(loaded!);
    expect('tokens' in pub).toBe(false);
    expect(pub.account).toBe('alice@example.com');
  });
});

describe('oauth PKCE & signed state cookie', () => {
  it('verifies signed transactions, rejects tampering/expiry, and blocks open redirects', () => {
    const key = deriveKeyFromSecret('oauth-cookie-key');
    const verifier = generateCodeVerifier();
    expect(computeCodeChallenge(verifier).length).toBeGreaterThan(30);

    const encoded = encodeOAuthTx(
      {
        state: 'state-123',
        codeVerifier: verifier,
        ownerId: 'local-dev',
        returnTo: '/connect',
        createdAt: 1_000_000,
      },
      key,
    );

    expect(decodeOAuthTx(encoded, key, 1_050_000)?.state).toBe('state-123');
    expect(decodeOAuthTx(`${encoded}tamper`, key, 1_050_000)).toBeNull();
    expect(decodeOAuthTx(encoded, key, 1_000_000 + 11 * 60_000)).toBeNull();

    expect(safeReturnTo('/connect/apps/app-gcal')).toBe('/connect/apps/app-gcal');
    expect(safeReturnTo('https://evil.example/phish')).toBe('/connect');
    expect(safeReturnTo('//evil.example/phish')).toBe('/connect');
  });
});

describe('Google Calendar integrations HTTP router', () => {
  const devSession: SessionSource = { mode: 'dev', read: async () => null };
  const idpSession: SessionSource = { mode: 'pending-idp', read: async () => null };

  it('reports honest not_configured status when OAuth env vars are missing and fails closed for pending-idp', async () => {
    const dir = makeTempDir();
    const config = readConfig({});
    const store = createFileIntegrationStore(dir, 'k');
    const router = createIntegrationsRouter({ config, sessionSource: idpSession, store });

    const statusRes = await invoke(router, { url: '/api/integrations/providers/google-calendar/status' });
    expect(statusRes.statusCode).toBe(200);
    const statusJson = JSON.parse(statusRes.body) as { status: { configured: boolean; missing: string[] } };
    expect(statusJson.status.configured).toBe(false);
    expect(statusJson.status.missing).toEqual(['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET']);

    const listRes = await invoke(router, { url: '/api/integrations' });
    expect(listRes.statusCode).toBe(401);
  });

  it('completes OAuth PKCE flow, refreshes expired token, reads events, and revokes on disconnect', async () => {
    const dir = makeTempDir();
    const config = readConfig({
      GOOGLE_OAUTH_CLIENT_ID: 'client-123',
      GOOGLE_OAUTH_CLIENT_SECRET: 'secret-456',
      CONNECTOR_ENCRYPTION_KEY: 'router-test-secret',
    });
    const store = createFileIntegrationStore(dir, config.connectorEncryptionKey);

    let nowMs = Date.parse('2026-12-26T08:00:00.000Z');
    const revokedTokens: string[] = [];
    let refreshCount = 0;

    const fakeFetch: FetchLike = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === 'https://oauth2.googleapis.com/token') {
        const body = new URLSearchParams(String(init?.body ?? ''));
        if (body.get('grant_type') === 'authorization_code') {
          return new Response(
            JSON.stringify({
              access_token: 'access-1',
              refresh_token: 'refresh-1',
              expires_in: 120,
              token_type: 'Bearer',
              scope: 'https://www.googleapis.com/auth/calendar.readonly openid email',
            }),
            { status: 200 },
          );
        }
        if (body.get('grant_type') === 'refresh_token') {
          refreshCount += 1;
          return new Response(
            JSON.stringify({
              access_token: 'access-2-refreshed',
              expires_in: 3600,
              token_type: 'Bearer',
            }),
            { status: 200 },
          );
        }
      }
      if (url === 'https://www.googleapis.com/oauth2/v2/userinfo') {
        return new Response(JSON.stringify({ email: 'ceaser@oasis.dev', name: 'Ceaser Zhao' }), { status: 200 });
      }
      if (url.startsWith('https://www.googleapis.com/calendar/v3/users/me/calendarList')) {
        return new Response(
          JSON.stringify({
            items: [{ id: 'ceaser@oasis.dev', summary: 'Ceaser', primary: true, accessRole: 'owner' }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/events')) {
        expect((init?.headers as Record<string, string>)?.authorization).toBe('Bearer access-2-refreshed');
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'ev-1',
                summary: 'Architecture review',
                location: 'Studio B',
                start: { dateTime: '2026-12-26T10:00:00Z' },
                end: { dateTime: '2026-12-26T11:00:00Z' },
                status: 'confirmed',
                attendees: [{ email: 'a@b.com' }, { email: 'c@d.com' }],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === 'https://oauth2.googleapis.com/revoke') {
        const body = new URLSearchParams(String(init?.body ?? ''));
        revokedTokens.push(body.get('token') ?? '');
        return new Response('', { status: 200 });
      }
      return new Response('not found', { status: 404 });
    };

    const router = createIntegrationsRouter({
      config,
      sessionSource: devSession,
      store,
      fetcher: fakeFetch,
      now: () => new Date(nowMs),
    });

    // 1. Start OAuth
    const startRes = await invoke(router, { url: '/api/integrations/oauth/google/start' });
    expect(startRes.statusCode).toBe(302);
    const authUrl = new URL(String(startRes.headers.location));
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/calendar.readonly openid email');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    const state = authUrl.searchParams.get('state')!;
    const setCookieHeader = Array.isArray(startRes.headers['set-cookie'])
      ? startRes.headers['set-cookie'][0]!
      : String(startRes.headers['set-cookie']);
    const cookiePair = setCookieHeader.split(';')[0]!;

    // 2. Callback with mismatched state fails cleanly
    const badCb = await invoke(router, {
      url: '/api/integrations/oauth/google/callback?code=abc&state=wrong',
      cookie: cookiePair,
    });
    expect(badCb.statusCode).toBe(302);
    expect(String(badCb.headers.location)).toContain('oauth_error=');

    // 3. Valid callback creates encrypted integration
    const okCb = await invoke(router, {
      url: `/api/integrations/oauth/google/callback?code=valid-code&state=${encodeURIComponent(state)}`,
      cookie: cookiePair,
    });
    expect(okCb.statusCode).toBe(302);
    const dest = String(okCb.headers.location);
    expect(dest).toMatch(/^\/connect\/integrations\/live-gcal-/);
    const id = dest.replace('/connect/integrations/', '').split('?')[0]!;

    // 4. Advance clock past expiry to verify automatic refresh on events read
    nowMs += 180_000;
    const evRes = await invoke(router, {
      url: `/api/integrations/${id}/events?calendarId=primary&range=7d`,
    });
    expect(evRes.statusCode).toBe(200);
    expect(refreshCount).toBe(1);
    const evJson = JSON.parse(evRes.body) as { events: { summary: string; attendeesCount: number }[] };
    expect(evJson.events).toHaveLength(1);
    expect(evJson.events[0]!.summary).toBe('Architecture review');
    expect(evJson.events[0]!.attendeesCount).toBe(2);

    // 5. Disconnect revokes refresh token upstream and removes local record
    const delRes = await invoke(router, { method: 'DELETE', url: `/api/integrations/${id}` });
    expect(delRes.statusCode).toBe(200);
    expect(revokedTokens).toEqual(['refresh-1']);
    expect(store.list('local-dev')).toEqual([]);
  });
});
