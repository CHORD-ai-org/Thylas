export type GlyphState = 'pending' | 'active' | 'done' | 'warn' | 'error' | 'readonly';

/**
 * Uniform 14px geometric status glyphs modeled after Linear's crisp minimal symbols.
 */
export function StatusGlyph({ state, size = 14 }: { state: GlyphState; size?: number }) {
  if (state === 'done') {
    return (
      <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="5.5" fill="var(--pv-ok)" />
        <path
          d="M4.6 7.1 6.2 8.7 9.5 5.4"
          stroke="var(--pv-on-solid)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (state === 'active') {
    return (
      <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="5" stroke="var(--pv-ink)" strokeWidth="1.25" />
        <path d="M7 2a5 5 0 0 1 5 5H7Z" fill="var(--pv-ink)" />
      </svg>
    );
  }

  if (state === 'warn') {
    return (
      <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="5" stroke="var(--pv-warn)" strokeWidth="1.25" strokeDasharray="2 2" />
        <circle cx="7" cy="7" r="1.7" fill="var(--pv-warn)" />
      </svg>
    );
  }

  if (state === 'error') {
    return (
      <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="5" stroke="var(--pv-error)" strokeWidth="1.25" />
        <path d="M5.2 5.2 8.8 8.8M8.8 5.2 5.2 8.8" stroke="var(--pv-error)" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
    );
  }

  if (state === 'readonly') {
    return (
      <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="5" stroke="var(--pv-ink-3)" strokeWidth="1.2" />
        <path d="M4.5 9.5 9.5 4.5" stroke="var(--pv-ink-3)" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="5" stroke="var(--pv-ink-3)" strokeWidth="1.2" />
    </svg>
  );
}
