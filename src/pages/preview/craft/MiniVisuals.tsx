/**
 * Quiet monochrome geometric SVG thumbnails for Explore-Linear style SurfaceCards.
 * Uses currentColor / --pv-* opacity channels so dark, warm, and light stay cohesive.
 */

export function MiniCotVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <rect x="2" y="6" width="52" height="4" rx="2" fill="var(--pv-ink)" opacity="0.22" />
      <rect x="94" y="6" width="16" height="4" rx="2" fill="var(--pv-ink)" opacity="0.14" />
      <rect x="2" y="20" width="68" height="4" rx="2" fill="var(--pv-ink)" opacity="0.72" />
      <rect x="76" y="20" width="10" height="4" rx="2" fill="var(--pv-ok)" opacity="0.75" />
      <rect x="94" y="20" width="16" height="4" rx="2" fill="var(--pv-ink)" opacity="0.3" />
      <rect x="2" y="34" width="44" height="4" rx="2" fill="var(--pv-ink)" opacity="0.2" />
      <rect x="94" y="34" width="16" height="4" rx="2" fill="var(--pv-ink)" opacity="0.14" />
      <rect x="2" y="48" width="58" height="4" rx="2" fill="var(--pv-ink)" opacity="0.2" />
      <rect x="94" y="48" width="16" height="4" rx="2" fill="var(--pv-ink)" opacity="0.14" />
    </svg>
  );
}

export function MiniMoveUpVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <rect x="18" y="4" width="52" height="6" rx="2" fill="var(--pv-ink)" opacity="0.68" />
      <path
        d="M24 10v28a6 6 0 0 0 6 6h10"
        stroke="var(--pv-ink)"
        strokeOpacity="0.26"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M24 22a6 6 0 0 0 6 6h10"
        stroke="var(--pv-ink)"
        strokeOpacity="0.26"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect x="46" y="25" width="48" height="5" rx="2" fill="var(--pv-ink)" opacity="0.36" />
      <rect x="46" y="41" width="34" height="5" rx="2" fill="var(--pv-ink)" opacity="0.2" />
      <circle cx="102" cy="27.5" r="3.5" fill="var(--pv-warn)" opacity="0.85" />
    </svg>
  );
}

export function MiniArtifactVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <rect x="6" y="8" width="24" height="38" rx="4" stroke="var(--pv-ink)" strokeOpacity="0.18" strokeWidth="1.1" />
      <rect x="11" y="15" width="14" height="3" rx="1.5" fill="var(--pv-ink)" opacity="0.26" />
      <rect x="11" y="22" width="10" height="3" rx="1.5" fill="var(--pv-ink)" opacity="0.16" />
      <path d="M30 27h10" stroke="var(--pv-ink)" strokeOpacity="0.28" strokeWidth="1.1" strokeDasharray="2 2" />
      <rect x="40" y="6" width="32" height="42" rx="4" stroke="var(--pv-ink)" strokeOpacity="0.45" strokeWidth="1.1" />
      <rect x="46" y="14" width="20" height="3.5" rx="1.75" fill="var(--pv-ink)" opacity="0.6" />
      <rect x="46" y="22" width="16" height="3" rx="1.5" fill="var(--pv-ink)" opacity="0.28" />
      <rect x="46" y="29" width="20" height="3" rx="1.5" fill="var(--pv-ok)" opacity="0.65" />
      <rect x="46" y="36" width="12" height="3" rx="1.5" fill="var(--pv-ink)" opacity="0.2" />
      <path d="M72 27h10" stroke="var(--pv-ink)" strokeOpacity="0.28" strokeWidth="1.1" />
      <rect x="82" y="11" width="24" height="32" rx="4" stroke="var(--pv-ok)" strokeOpacity="0.5" strokeWidth="1.1" />
      <circle cx="94" cy="27" r="4" fill="var(--pv-ok)" opacity="0.72" />
    </svg>
  );
}

export function MiniComponentVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <rect x="18" y="6" width="90" height="16" rx="5" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <rect x="26" y="12" width="38" height="4" rx="2" fill="var(--pv-ink)" opacity="0.45" />
      <circle cx="96" cy="14" r="2.8" fill="var(--pv-ok)" opacity="0.7" />
      <rect x="18" y="30" width="42" height="18" rx="5" stroke="var(--pv-ink)" strokeOpacity="0.16" strokeWidth="1.1" />
      <rect x="66" y="30" width="42" height="18" rx="5" stroke="var(--pv-ink)" strokeOpacity="0.16" strokeWidth="1.1" />
    </svg>
  );
}

export function MiniMemoryVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <line x1="30" y1="27" x2="62" y2="14" stroke="var(--pv-ink)" strokeOpacity="0.2" strokeWidth="1.1" />
      <line x1="30" y1="27" x2="62" y2="40" stroke="var(--pv-ink)" strokeOpacity="0.2" strokeWidth="1.1" />
      <line x1="62" y1="14" x2="96" y2="27" stroke="var(--pv-ink)" strokeOpacity="0.16" strokeDasharray="2.5 2.5" strokeWidth="1.1" />
      <circle cx="30" cy="27" r="5" stroke="var(--pv-ink)" strokeOpacity="0.75" strokeWidth="1.3" />
      <circle cx="62" cy="14" r="4" fill="var(--pv-ink)" opacity="0.45" />
      <circle cx="62" cy="40" r="4" stroke="var(--pv-ink)" strokeOpacity="0.3" strokeWidth="1.2" />
      <circle cx="96" cy="27" r="4" stroke="var(--pv-warn)" strokeOpacity="0.78" strokeWidth="1.2" />
    </svg>
  );
}

export function MiniInboxVisual() {
  return (
    <svg width="112" height="54" viewBox="0 0 112 54" fill="none" aria-hidden>
      <rect x="4" y="4" width="38" height="46" rx="5" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <rect x="10" y="12" width="26" height="8" rx="2.5" fill="var(--pv-ink)" opacity="0.22" />
      <rect x="10" y="24" width="22" height="5" rx="2" fill="var(--pv-ink)" opacity="0.12" />
      <rect x="10" y="33" width="24" height="5" rx="2" fill="var(--pv-ink)" opacity="0.12" />
      <rect x="48" y="4" width="60" height="46" rx="5" stroke="var(--pv-ink)" strokeOpacity="0.18" strokeWidth="1.1" />
      <circle cx="61" cy="17" r="4.5" fill="var(--pv-ink)" opacity="0.72" />
      <rect x="56" y="27" width="42" height="16" rx="3.5" fill="var(--pv-ink)" opacity="0.1" />
    </svg>
  );
}

export function MiniLevelDiagram({ level }: { level: 'L1' | 'L23' | 'L4' | 'L5' }) {
  if (level === 'L1') {
    return (
      <svg width="78" height="44" viewBox="0 0 78 44" fill="none" aria-hidden>
        <rect x="6" y="10" width="52" height="6" rx="3" fill="var(--pv-ink)" opacity="0.34" />
        <rect x="6" y="22" width="66" height="6" rx="3" fill="var(--pv-ink)" opacity="0.18" />
        <rect x="6" y="34" width="38" height="6" rx="3" fill="var(--pv-ink)" opacity="0.12" />
      </svg>
    );
  }
  if (level === 'L23') {
    return (
      <svg width="78" height="44" viewBox="0 0 78 44" fill="none" aria-hidden>
        <rect x="6" y="8" width="22" height="12" rx="3" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
        <path d="M28 14h14" stroke="var(--pv-ink)" strokeOpacity="0.3" strokeWidth="1.1" />
        <rect x="42" y="8" width="28" height="12" rx="3" stroke="var(--pv-ink)" strokeOpacity="0.5" strokeWidth="1.1" />
        <rect x="24" y="28" width="46" height="8" rx="3" fill="var(--pv-ok)" opacity="0.25" />
      </svg>
    );
  }
  if (level === 'L4') {
    return (
      <svg width="78" height="44" viewBox="0 0 78 44" fill="none" aria-hidden>
        <circle cx="14" cy="22" r="4" fill="var(--pv-ok)" opacity="0.7" />
        <line x1="18" y1="22" x2="34" y2="22" stroke="var(--pv-ink)" strokeOpacity="0.28" strokeWidth="1.2" />
        <circle cx="38" cy="22" r="4" fill="var(--pv-ink)" opacity="0.78" />
        <line x1="42" y1="22" x2="58" y2="22" stroke="var(--pv-ink)" strokeOpacity="0.2" strokeWidth="1.2" />
        <circle cx="62" cy="22" r="4" stroke="var(--pv-ink)" strokeOpacity="0.35" strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg width="78" height="44" viewBox="0 0 78 44" fill="none" aria-hidden>
      <circle cx="38" cy="22" r="5" fill="var(--pv-ink)" opacity="0.72" />
      <line x1="38" y1="22" x2="14" y2="10" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <line x1="38" y1="22" x2="64" y2="10" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <line x1="38" y1="22" x2="14" y2="34" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <line x1="38" y1="22" x2="64" y2="34" stroke="var(--pv-ink)" strokeOpacity="0.24" strokeWidth="1.1" />
      <circle cx="14" cy="10" r="3" stroke="var(--pv-ink)" strokeOpacity="0.4" strokeWidth="1.1" />
      <circle cx="64" cy="10" r="3" stroke="var(--pv-warn)" strokeOpacity="0.8" strokeWidth="1.1" />
      <circle cx="14" cy="34" r="3" stroke="var(--pv-ink)" strokeOpacity="0.4" strokeWidth="1.1" />
      <circle cx="64" cy="34" r="3" stroke="var(--pv-ink)" strokeOpacity="0.4" strokeWidth="1.1" />
    </svg>
  );
}
