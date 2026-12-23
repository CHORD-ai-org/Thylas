import { beforeEach, describe, expect, it } from 'vitest';
import { isFileFavorite, toggleFileFavorite } from './fileFavorites';

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe('fileFavorites', () => {
  beforeEach(() => {
    const storage = makeStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
    for (const id of ['f-a', 'f-b']) {
      if (isFileFavorite(id)) toggleFileFavorite(id);
    }
  });

  it('toggles favorite state on and off and persists to localStorage', () => {
    expect(isFileFavorite('f-a')).toBe(false);

    expect(toggleFileFavorite('f-a')).toBe(true);
    expect(isFileFavorite('f-a')).toBe(true);
    expect(localStorage.getItem('thylas:file-favorites:v1')).toContain('f-a');

    expect(toggleFileFavorite('f-b')).toBe(true);
    expect(isFileFavorite('f-b')).toBe(true);

    expect(toggleFileFavorite('f-a')).toBe(false);
    expect(isFileFavorite('f-a')).toBe(false);
    expect(isFileFavorite('f-b')).toBe(true);
  });
});
