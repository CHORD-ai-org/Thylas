import { describe, expect, it } from 'vitest';
import {
  AVATAR_ARCHETYPE_COUNT,
  AVATAR_HUES,
  AVATAR_MOTIF_COUNT,
  avatarFontOf,
  avatarStroke,
  avatarStyleFor,
  avatarStyleOf,
  compileAvatarPrompt,
  isAvatarConfig,
  isSafeAvatarImageUrl,
} from './coworker-avatar';

describe('coworker avatars', () => {
  it('is deterministic for an id', () => {
    expect(avatarStyleOf('cw-reviewer')).toEqual(avatarStyleOf('cw-reviewer'));
  });

  it('spreads the three seed coworkers across looks', () => {
    const seeds = ['cw-reviewer', 'cw-scribe', 'cw-archivist'].map(avatarStyleOf);
    expect(new Set(seeds.map((s) => s.hair)).size).toBeGreaterThan(1);
    expect(new Set(seeds.map((s) => s.hue)).size).toBe(3);
    expect(seeds.every((s) => AVATAR_HUES.includes(s.hue))).toBe(true);
  });

  it('keeps every derived dimension in range', () => {
    for (let i = 0; i < 200; i += 1) {
      const style = avatarStyleOf(`cw-${i}`);
      expect([0, 1, 2]).toContain(style.hair);
      expect([0, 1, 2]).toContain(style.accessory);
      expect(AVATAR_HUES).toContain(style.hue);
      expect(style.archetype).toBeGreaterThanOrEqual(0);
      expect(style.archetype).toBeLessThan(AVATAR_ARCHETYPE_COUNT);
      expect(style.motif).toBeGreaterThanOrEqual(0);
      expect(style.motif).toBeLessThan(AVATAR_MOTIF_COUNT);
    }
  });

  it('supports deterministic seed rerolls and explicit archetype overrides', () => {
    const base = avatarStyleFor('cw-reviewer');
    const custom = avatarStyleFor('cw-reviewer', { mode: 'vector', archetype: 7, motif: 2 });
    expect(custom.archetype).toBe(7);
    expect(custom.motif).toBe(2);
    expect(base.archetype).not.toBe(undefined);
  });

  it('gives the three seed coworkers three different name faces', () => {
    const fonts = ['cw-reviewer', 'cw-scribe', 'cw-archivist'].map(avatarFontOf);
    expect(new Set(fonts).size).toBe(3);
    for (let i = 0; i < 200; i += 1) expect([0, 1, 2]).toContain(avatarFontOf(`cw-${i}`));
  });

  it('allows any plain colour name or hex, rejects markup', () => {
    expect(avatarStroke('#ff6b6b', 'clay')).toBe('#ff6b6b');
    expect(avatarStroke('emerald', 'clay')).toBe('emerald');
    expect(avatarStroke(undefined, 'clay')).toBe('var(--cover-clay)');
    expect(avatarStroke('url(javascript:alert(1))', 'clay')).toBe('var(--cover-clay)');
    expect(avatarStroke('<script>', 'clay')).toBe('var(--cover-clay)');
  });

  it('validates AvatarConfig and rejects unsafe image URLs', () => {
    expect(isAvatarConfig({ mode: 'vector', seed: 'abc', archetype: 3, motif: 1 })).toBe(true);
    expect(isAvatarConfig({ mode: 'image', imageUrl: '/api/coworkers/cw-1/avatar/cw-1-abc123.png' })).toBe(true);
    expect(isSafeAvatarImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeAvatarImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAvatarImageUrl('https://evil.example/x.png')).toBe(false);
  });

  it('compiles a style-locked editorial avatar prompt', () => {
    const prompt = compileAvatarPrompt({
      name: 'Mira',
      role: 'Research Specialist',
      style: 'woodcut-minimal',
      hue: 'clay',
    });
    expect(prompt).toContain('woodcut');
    expect(prompt).toContain('terracotta');
    expect(prompt).toContain('Research Specialist');
    expect(prompt).toContain('NO text');
  });
});
