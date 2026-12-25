/// <reference types="node" />
/**
 * Authenticated encryption (AES-256-GCM) for OAuth tokens stored locally on disk.
 *
 * Key resolution:
 * 1. If `CONNECTOR_ENCRYPTION_KEY` is provided in the server config, derive a
 *    32-byte key from it (direct hex decode for 64-hex keys, SHA-256 otherwise).
 * 2. Otherwise, in local dev, generate a cryptographically random 32-byte key
 *    once and persist it at `<rootDir>/.key` with mode `0o600`. No hardcoded
 *    fallback secret ever lives in source code.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type EncryptedBlob = {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
};

const IV_BYTES = 12;
const KEY_BYTES = 32;

export function deriveKeyFromSecret(secret: string): Buffer {
  const trimmed = secret.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  return createHash('sha256').update(trimmed, 'utf8').digest();
}

export function resolveEncryptionKey(envKey: string, rootDir: string): Buffer {
  if (envKey.trim() !== '') {
    return deriveKeyFromSecret(envKey);
  }
  mkdirSync(rootDir, { recursive: true });
  const keyFile = join(rootDir, '.key');
  if (existsSync(keyFile)) {
    const raw = readFileSync(keyFile, 'utf8').trim();
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const fresh = randomBytes(KEY_BYTES);
  writeFileSync(keyFile, fresh.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  return fresh;
}

export function encryptSecret(plaintext: string, key: Buffer): EncryptedBlob {
  if (key.length !== KEY_BYTES) {
    throw new Error(`Encryption key must be ${KEY_BYTES} bytes.`);
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    data: ciphertext.toString('base64url'),
  };
}

export function decryptSecret(blob: EncryptedBlob, key: Buffer): string {
  if (key.length !== KEY_BYTES) {
    throw new Error(`Encryption key must be ${KEY_BYTES} bytes.`);
  }
  if (!blob || blob.v !== 1 || blob.alg !== 'aes-256-gcm') {
    throw new Error('Unsupported encrypted payload format.');
  }
  const iv = Buffer.from(blob.iv, 'base64url');
  const tag = Buffer.from(blob.tag, 'base64url');
  const data = Buffer.from(blob.data, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(data), decipher.final()]);
  return plaintext.toString('utf8');
}

export function isEncryptedBlob(value: unknown): value is EncryptedBlob {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<EncryptedBlob>;
  return (
    v.v === 1 &&
    v.alg === 'aes-256-gcm' &&
    typeof v.iv === 'string' &&
    typeof v.tag === 'string' &&
    typeof v.data === 'string'
  );
}
