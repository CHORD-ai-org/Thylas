/// <reference types="node" />
/**
 * Generic OAuth 2.0 + PKCE (S256) transaction helpers with HMAC-signed
 * HttpOnly state cookies. Reusable across Google, GitHub, Notion, Linear, etc.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const OAUTH_TX_COOKIE = 'thylas_oauth_tx';
const TX_TTL_MS = 10 * 60 * 1000; // 10 minutes

export type OAuthTransaction = {
  state: string;
  codeVerifier: string;
  ownerId: string;
  returnTo: string;
  createdAt: number;
};

export function generateCodeVerifier(): string {
  return randomBytes(32).toString('base64url');
}

export function computeCodeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

export function generateOAuthState(): string {
  return randomBytes(24).toString('base64url');
}

/** Prevent open redirects: only allow same-origin relative app paths. */
export function safeReturnTo(raw: string | null | undefined, fallback = '/connect'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

function sign(payloadB64: string, key: Buffer): string {
  return createHmac('sha256', key).update(payloadB64, 'ascii').digest('base64url');
}

export function encodeOAuthTx(tx: OAuthTransaction, key: Buffer): string {
  const payload = Buffer.from(JSON.stringify(tx), 'utf8').toString('base64url');
  const sig = sign(payload, key);
  return `${payload}.${sig}`;
}

export function decodeOAuthTx(
  cookieVal: string | null,
  key: Buffer,
  nowMs = Date.now(),
): OAuthTransaction | null {
  if (!cookieVal) return null;
  const dot = cookieVal.indexOf('.');
  if (dot <= 0) return null;
  const payload = cookieVal.slice(0, dot);
  const sig = cookieVal.slice(dot + 1);
  const expected = sign(payload, key);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<OAuthTransaction>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.ownerId !== 'string' ||
      typeof parsed.returnTo !== 'string' ||
      typeof parsed.createdAt !== 'number'
    ) {
      return null;
    }
    if (nowMs - parsed.createdAt > TX_TTL_MS || parsed.createdAt > nowMs + 60_000) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      ownerId: parsed.ownerId,
      returnTo: safeReturnTo(parsed.returnTo),
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key !== name) continue;
    const val = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  }
  return null;
}

export function buildOAuthTxCookie(value: string, secure: boolean): string {
  const parts = [
    `${OAUTH_TX_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/api/integrations/oauth',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(TX_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearOAuthTxCookie(secure: boolean): string {
  const parts = [
    `${OAUTH_TX_COOKIE}=`,
    'Path=/api/integrations/oauth',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
