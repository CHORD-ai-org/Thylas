import { describe, expect, it } from 'vitest';
import { canonicalJson, hashOf, sha256Hex } from './hash';

describe('sha256', () => {
  it('matches the published vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('hashes past one block and stays stable', () => {
    const long = 'x'.repeat(1000);
    expect(sha256Hex(long)).toBe(sha256Hex(long));
    expect(sha256Hex(long)).toHaveLength(64);
    expect(sha256Hex('x'.repeat(55))).not.toBe(sha256Hex('x'.repeat(56)));
  });
});

describe('canonicalJson', () => {
  it('sorts keys so insertion order cannot change the digest', () => {
    const a = { id: 'card', x: 10, sectionId: 'sec', lines: ['one'] };
    const b = { lines: ['one'], sectionId: 'sec', x: 10, id: 'card' };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(hashOf(a)).toBe(hashOf(b));
  });

  it('drops undefined the way JSON does, and keeps null', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(canonicalJson({ a: null })).toBe('{"a":null}');
  });

  it('refuses values that cannot round-trip', () => {
    expect(() => canonicalJson({ x: Number.NaN })).toThrow(/finite/);
    expect(() => canonicalJson({ x: Infinity })).toThrow(/finite/);
    expect(() => canonicalJson({ f: () => 1 })).toThrow(/unsupported/);
  });
});
