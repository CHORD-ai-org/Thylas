/**
 * Wire shapes and validated reads for the User domain (Phase 2, A0).
 *
 * `src/state/user.ts` re-exports these types so existing UI imports stay put;
 * a future server route imports this same file (D-006 pattern). Nothing here
 * reads a store, a session, or the network. No API path is declared yet: where
 * the User state lives is still an open decision (PHASE-2-USER.md Q1).
 */
/* The extension is written out: this module is loaded by the server too, and
   a value import has to resolve under plain Node. */
import { readSelection, type AiSelection } from './ai.ts';

export type Landing = 'overview' | 'recently' | 'notes';
export type Density = 'comfortable' | 'compact';
/** Palette: neutral black (default), warm paper, neutral white.
    The default moved to dark with the clawsgo benchmark (B-01): the product is
    used for long sessions, and the reference's quality bar is set on a dark
    ground. Warm and white remain first-class themes, one click away. */
export type Theme = 'warm' | 'dark' | 'light';

export type Prefs = {
  landing: Landing;
  density: Density;
  theme: Theme;
  /** A workspace id, resolved against the live list by whoever renders it. */
  defaultWorkspace: string | null;
  /**
   * The model this person picked, or null for the server default. Since D-061
   * a model is a provider and a model id; a selection the server no longer
   * serves is dropped on read and the default takes over.
   */
  model: AiSelection | null;
};

export const DEFAULT_PREFS: Prefs = {
  landing: 'overview',
  density: 'comfortable',
  theme: 'dark',
  defaultWorkspace: null,
  model: null,
};

const LANDINGS: Landing[] = ['overview', 'recently', 'notes'];
const DENSITIES: Density[] = ['comfortable', 'compact'];
const THEMES: Theme[] = ['warm', 'dark', 'light'];

/**
 * Validated read of a persisted `prefs` object. Bad entries are dropped, never
 * the whole envelope: a hand-edited payload loses the entry, not the library.
 */
export function readPrefs(value: unknown): Partial<Prefs> {
  if (typeof value !== 'object' || value === null) return {};
  const raw = value as Record<string, unknown>;
  const prefs: Partial<Prefs> = {};
  if (typeof raw.landing === 'string' && LANDINGS.includes(raw.landing as Landing)) {
    prefs.landing = raw.landing as Landing;
  }
  if (typeof raw.density === 'string' && DENSITIES.includes(raw.density as Density)) {
    prefs.density = raw.density as Density;
  }
  if (typeof raw.theme === 'string' && THEMES.includes(raw.theme as Theme)) {
    prefs.theme = raw.theme as Theme;
  }
  if (typeof raw.defaultWorkspace === 'string') {
    prefs.defaultWorkspace = raw.defaultWorkspace;
  } else if (raw.defaultWorkspace === null) {
    prefs.defaultWorkspace = null;
  }
  /* A model the server no longer serves is dropped, not carried: the picker
     falls back to the server default instead of asking for a refusal. */
  if ('model' in raw) {
    prefs.model = readSelection(raw.model);
  }
  return prefs;
}

/** A blank or non-string name means "fall back to the identity provider". */
export function readDisplayName(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/* ---- Phase 2 A1: the server-side User surface (D-059) ------------------- */

export const USER_PATH = '/api/user';
export const USER_DISPLAY_NAME_MAX = 40;

/** `null` means no override: the identity provider's name is used. */
export type UserDto = { displayName: string | null };
export type UserPatch = { displayName: string | null };

export type UserErrorKind =
  | 'contract'
  | 'unauthorized'
  | 'forbidden'
  | 'not_configured'
  | 'upstream';

export type UserErr = {
  ok: false;
  kind: UserErrorKind;
  message: string;
  retryable: boolean;
};

export type UserResultBody = { ok: true; user: UserDto } | UserErr;

/** Only an upstream failure can change on a second attempt. */
export function userFailure(kind: UserErrorKind, message: string): UserErr {
  return { ok: false, kind, message, retryable: kind === 'upstream' };
}

export function statusForUser(kind: UserErrorKind): number {
  if (kind === 'contract') return 400;
  if (kind === 'unauthorized') return 401;
  if (kind === 'forbidden') return 403;
  return 503;
}

/** Only a bounded string or an explicit clear is accepted. */
export function isUserPatch(value: unknown): value is UserPatch {
  if (typeof value !== 'object' || value === null) return false;
  const raw = value as Record<string, unknown>;
  if (!('displayName' in raw)) return false;
  if (raw.displayName === null) return true;
  return typeof raw.displayName === 'string' && raw.displayName.length <= USER_DISPLAY_NAME_MAX;
}

/** A blank override is the same as clearing it. */
export function normalizeDisplayName(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
