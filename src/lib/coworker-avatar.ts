/**
 * Coworker avatar engine (v3.0 — Two-Layer Hybrid Pipeline).
 *
 * Layer 1 (always available, zero latency): Parametric Editorial Vector Engine
 * with 12 distinct portrait archetypes, 6 architectural frame motifs, and 6
 * subtle facial/collar marks over binary `--avatar-ground` + signature stroke.
 *
 * Layer 2 (opt-in, server-backed): Style-locked AI Portrait Generation Pipeline
 * (`POST /api/coworkers/:id/avatar/generate`) or validated user upload, with
 * deterministic fallback to Layer 1 whenever offline or unconfigured.
 */

export const AVATAR_HUES = ['blue', 'green', 'clay', 'violet', 'teal', 'amber'] as const;
export type AvatarHue = (typeof AVATAR_HUES)[number];

export const AVATAR_ARCHETYPE_COUNT = 12;
export const AVATAR_MOTIF_COUNT = 6;
export const AVATAR_MARK_COUNT = 6;

export const AVATAR_AI_STYLES = ['etched-ink', 'woodcut-minimal', 'architectural-line'] as const;
export type AvatarAiStyle = (typeof AVATAR_AI_STYLES)[number];

export const AVATAR_API_BASE = '/api/coworkers';
export const AVATAR_STATUS_PATH = '/api/coworkers/avatar/status';

export type AvatarStyle = {
  /** Legacy 3-bucket hair index (kept for backward compatibility & tests). */
  hair: 0 | 1 | 2;
  /** Legacy 3-bucket accessory index (kept for backward compatibility & tests). */
  accessory: 0 | 1 | 2;
  hue: AvatarHue;
  /** Expanded 12-archetype editorial portrait silhouette. */
  archetype: number;
  /** Architectural background hairline motif (0..5; suppressed at <= 28px). */
  motif: number;
  /** Refined detail mark: spectacles, frames, earring, collar pin, etc. (0..5). */
  mark: number;
};

export type AvatarConfig = {
  mode: 'vector' | 'image';
  /** Optional custom seed for instant deterministic vector rerolling. */
  seed?: string;
  /** Optional CSS colour name or #hex stroke override. */
  color?: string;
  /** Optional explicit archetype index (0..11). */
  archetype?: number;
  /** Optional explicit architectural motif index (0..5). */
  motif?: number;
  /** Optional explicit detail mark index (0..5). */
  mark?: number;
  /** Preferred art direction style for AI portrait generation. */
  aiStyle?: AvatarAiStyle;
  /** Safe server asset path (`/api/coworkers/...`) or validated image data URL. */
  imageUrl?: string;
};

/** Three broad faces for the name under a plate: sans, mono, serif. */
export type AvatarFont = 0 | 1 | 2;

export type AvatarPromptInput = {
  name: string;
  role?: string;
  description?: string;
  style?: AvatarAiStyle;
  hue?: AvatarHue;
  color?: string;
};

const HUE_INK_NAME: Record<AvatarHue, string> = {
  blue: 'muted slate indigo ink',
  green: 'muted sage forest ink',
  clay: 'warm terracotta sienna ink',
  violet: 'dusty plum violet ink',
  teal: 'deep mineral teal ink',
  amber: 'burnished ochre gold ink',
};

const AI_STYLE_DIRECTIVE: Record<AvatarAiStyle, string> = {
  'etched-ink':
    'fine editorial dip-pen ink etching, delicate drypoint contour lines, generous negative space, serene timeless expression',
  'woodcut-minimal':
    'modernist minimalist woodcut print portrait, bold sculptural silhouette shapes with crisp negative-space facial features, museum gallery print feel',
  'architectural-line':
    'technical architectural draft portrait, ultra-clean monoline ink geometry, subtle hairline meridian accent, Bauhaus editorial composure',
};

/** FNV-1a: small, stable, and independent of the cover module's hash. */
function hash(id: string): number {
  let value = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    value ^= id.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

export function avatarStyleOf(id: string): AvatarStyle {
  const value = hash(id);
  return {
    hair: (value % 3) as AvatarStyle['hair'],
    accessory: (Math.floor(value / 7) % 3) as AvatarStyle['accessory'],
    hue: AVATAR_HUES[Math.floor(value / 23) % AVATAR_HUES.length]!,
    archetype: value % AVATAR_ARCHETYPE_COUNT,
    motif: Math.floor(value / 17) % AVATAR_MOTIF_COUNT,
    mark: Math.floor(value / 31) % AVATAR_MARK_COUNT,
  };
}

export function avatarStyleFor(id: string, config?: AvatarConfig): AvatarStyle {
  const seedKey = config?.seed && config.seed.trim() !== '' ? `${id}:${config.seed.trim()}` : id;
  const base = avatarStyleOf(seedKey);
  return {
    ...base,
    archetype:
      typeof config?.archetype === 'number' &&
      Number.isInteger(config.archetype) &&
      config.archetype >= 0 &&
      config.archetype < AVATAR_ARCHETYPE_COUNT
        ? config.archetype
        : base.archetype,
    motif:
      typeof config?.motif === 'number' &&
      Number.isInteger(config.motif) &&
      config.motif >= 0 &&
      config.motif < AVATAR_MOTIF_COUNT
        ? config.motif
        : base.motif,
    mark:
      typeof config?.mark === 'number' &&
      Number.isInteger(config.mark) &&
      config.mark >= 0 &&
      config.mark < AVATAR_MARK_COUNT
        ? config.mark
        : base.mark,
  };
}

/** The name under a plate uses one of three typefaces, derived from the id. */
export function avatarFontOf(id: string): AvatarFont {
  return (Math.floor(hash(id) / 13) % 3) as AvatarFont;
}

/** Accepts any plain CSS colour name or #hex; empty or unsafe falls back to the
    derived hue token. Prevents SVG attribute injection from hand-edited state. */
export function avatarStroke(color: string | undefined, fallback: AvatarHue): string {
  if (!color) return `var(--cover-${fallback})`;
  const clean = color.trim();
  if (clean === '') return `var(--cover-${fallback})`;
  if (/^[a-zA-Z]{3,20}$/.test(clean)) return clean;
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(clean)) return clean;
  return `var(--cover-${fallback})`;
}

/** Only allow local API avatar routes or safe raster data URLs (no SVG/JS URLs). */
export function isSafeAvatarImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > 3_200_000) return false;
  if (/^\/api\/coworkers\/[a-zA-Z0-9_-]+\/avatar\/[a-zA-Z0-9._-]+$/.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return true;
  return false;
}

export function isAvatarConfig(value: unknown): value is AvatarConfig {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<AvatarConfig>;
  if (v.mode !== 'vector' && v.mode !== 'image') return false;
  if (v.seed !== undefined && (typeof v.seed !== 'string' || v.seed.length > 64)) return false;
  if (v.color !== undefined && (typeof v.color !== 'string' || v.color.length > 32)) return false;
  if (
    v.archetype !== undefined &&
    (typeof v.archetype !== 'number' || !Number.isInteger(v.archetype) || v.archetype < 0 || v.archetype >= AVATAR_ARCHETYPE_COUNT)
  ) {
    return false;
  }
  if (
    v.motif !== undefined &&
    (typeof v.motif !== 'number' || !Number.isInteger(v.motif) || v.motif < 0 || v.motif >= AVATAR_MOTIF_COUNT)
  ) {
    return false;
  }
  if (
    v.mark !== undefined &&
    (typeof v.mark !== 'number' || !Number.isInteger(v.mark) || v.mark < 0 || v.mark >= AVATAR_MARK_COUNT)
  ) {
    return false;
  }
  if (v.aiStyle !== undefined && !AVATAR_AI_STYLES.includes(v.aiStyle)) return false;
  if (v.imageUrl !== undefined && !isSafeAvatarImageUrl(v.imageUrl)) return false;
  return true;
}

/**
 * Style-locked prompt compiler for Layer 2 AI portrait generation.
 * Enforces Thylas's quiet editorial aesthetic so generated portraits harmonize
 * with dark (#0E0E10) and warm paper (#F7F2E9) surfaces without visual clash.
 */
export function compileAvatarPrompt(input: AvatarPromptInput): string {
  const style = input.style ?? 'etched-ink';
  const hue = input.hue ?? 'clay';
  const inkTone = input.color && /^#[0-9a-fA-F]{3,6}$/.test(input.color.trim())
    ? `single accent ink tone ${input.color.trim()}`
    : HUE_INK_NAME[hue];
  const personaBits = [input.role?.trim(), input.description?.trim()]
    .filter((part): part is string => Boolean(part && part.length > 0))
    .join(' — ')
    .slice(0, 180);

  return [
    'Centered head-and-shoulders square editorial portrait of a calm intellectual colleague.',
    `Visual style: ${AI_STYLE_DIRECTIVE[style]}.`,
    `Palette: pure flat obsidian charcoal background (#0E0E10) with crisp ${inkTone} and ivory off-white linework only.`,
    personaBits ? `Subtle character essence: ${personaBits}.` : `Character name impression: ${input.name.trim().slice(0, 60)}.`,
    'Composition: generous margin around head and shoulders, clean silhouette, gallery-grade restraint.',
    'Strict exclusions: NO text, NO letters, NO watermark, NO frame border, NO photorealistic skin, NO 3D plastic render, NO neon glow, NO anime style, NO rainbow gradients, NO busy background.',
  ].join(' ');
}
