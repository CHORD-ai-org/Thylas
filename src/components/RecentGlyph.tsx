import type { FileKind } from '../lib/types';
import { CoworkerAvatar } from './CoworkerAvatar';

export type RecentGlyphKind = 'file' | 'note' | 'board' | 'process' | 'thread' | 'coworker';

export type RecentGlyphProps = {
  kind: RecentGlyphKind;
  fileKind?: FileKind;
  state?: string;
  coworkerId?: string;
  size?: number;
  dimmed?: boolean;
};

/**
 * Expressive, borderless 18×18 vector object glyphs inspired by Notion's
 * calm dark-mode "Recently" list — direct colored silhouettes with zero
 * boxy frame borders so icon + title read cleanly at a glance.
 */
export function RecentGlyph({
  kind,
  fileKind = 'txt',
  state,
  coworkerId,
  size = 18,
  dimmed = false,
}: RecentGlyphProps) {
  if (kind === 'coworker' && coworkerId) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          opacity: dimmed ? 0.72 : 1,
          flex: '0 0 auto',
        }}
      >
        <CoworkerAvatar id={coworkerId} size={size} />
      </span>
    );
  }

  const wrapStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: size,
    height: size,
    flex: '0 0 auto',
    opacity: dimmed ? 0.68 : 1,
    transition: 'opacity 140ms ease',
  } as const;

  /* Whiteboard / Tracker — vibrant Notion-blue grid target + diagonal jump arrow */
  if (kind === 'board') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <circle cx="9.2" cy="9.6" r="5.8" stroke="#3B82F6" strokeWidth="1.75" />
          <circle cx="9.2" cy="9.6" r="2.2" fill="#3B82F6" />
          <circle cx="14.6" cy="4.4" r="1.9" fill="#3B82F6" />
          <path
            d="M11.6 15.8 16.4 11M16.4 11h-3.6M16.4 11v3.6"
            stroke="var(--ink-2)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  /* Process / Run — sleek display monitor tinted by run state (like Notion Backend icon) */
  if (kind === 'process') {
    const screenColor =
      state === 'running'
        ? '#3B82F6'
        : state === 'needs_input'
          ? '#D99B38'
          : state === 'failed'
            ? '#E05252'
            : '#5B7C99';
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <rect
            x="2.4"
            y="3.4"
            width="15.2"
            height="10.4"
            rx="2.1"
            fill={screenColor}
            fillOpacity="0.28"
            stroke={screenColor}
            strokeWidth="1.5"
          />
          <path
            d="M6.4 8.6 8.2 10 6.4 11.4M9.6 11.4h3.2"
            stroke={screenColor}
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.2 16.6h5.6M10 13.8v2.8"
            stroke="var(--ink-3)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  /* Thread — calm rounded chat bubble */
  if (kind === 'thread') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <path
            d="M4.2 5.2A2.4 2.4 0 0 1 6.6 2.8h6.8a2.4 2.4 0 0 1 2.4 2.4v6.2a2.4 2.4 0 0 1-2.4 2.4H8.6L5 16.8v-3H4.6a2.4 2.4 0 0 1-2.4-2.4V5.2h2Z"
            fill="#8B7AE0"
            fillOpacity="0.22"
            stroke="#9B8CFF"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M6.6 7.4h6.8M6.6 10.2h4.4"
            stroke="#9B8CFF"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  /* Note — clean minimal Notion folded-page outline */
  if (kind === 'note') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <path
            d="M5.2 2.8h6.6L15.8 6.8v9.6a1.4 1.4 0 0 1-1.4 1.4H5.2a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4Z"
            stroke="var(--ink-2)"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M11.6 2.8v4.2h4.2"
            stroke="var(--ink-2)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  /* File — expressive color-coded vector icons by file format */
  if (fileKind === 'parquet') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <ellipse cx="10" cy="5.4" rx="5.8" ry="2.4" fill="#8B7AE0" fillOpacity="0.26" stroke="#8B7AE0" strokeWidth="1.45" />
          <path d="M4.2 5.4v4.6c0 1.3 2.6 2.4 5.8 2.4s5.8-1.1 5.8-2.4V5.4" stroke="#8B7AE0" strokeWidth="1.45" />
          <path d="M4.2 10v4.6c0 1.3 2.6 2.4 5.8 2.4s5.8-1.1 5.8-2.4V10" stroke="#8B7AE0" strokeWidth="1.45" />
        </svg>
      </span>
    );
  }

  if (fileKind === 'pdf') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <path
            d="M5.2 2.8h6.5L15.8 6.9v9.5a1.4 1.4 0 0 1-1.4 1.4H5.2a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4Z"
            fill="#E05252"
            fillOpacity="0.2"
            stroke="#E05252"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M7 10.6h6M7 13.4h4"
            stroke="#E05252"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (fileKind === 'csv') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <rect
            x="3.2"
            y="3.6"
            width="13.6"
            height="12.8"
            rx="2"
            fill="#4F9E68"
            fillOpacity="0.2"
            stroke="#4F9E68"
            strokeWidth="1.45"
          />
          <path d="M3.2 8h13.6M8.2 8v8.4M12.6 8v8.4" stroke="#4F9E68" strokeWidth="1.35" />
        </svg>
      </span>
    );
  }

  if (fileKind === 'md') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <path
            d="M5.2 2.8h6.5L15.8 6.9v9.5a1.4 1.4 0 0 1-1.4 1.4H5.2a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4Z"
            fill="#5B8DEF"
            fillOpacity="0.18"
            stroke="#5B8DEF"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M6.8 12.6V8.4l2.1 2.4 2.1-2.4v4.2M13.2 8.4v4.2"
            stroke="#5B8DEF"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (fileKind === 'json') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <path
            d="M7.6 4.4c-1.4 0-2 .8-2 2v1.8c0 1-.5 1.6-1.4 1.8.9.2 1.4.8 1.4 1.8v1.8c0 1.2.6 2 2 2M12.4 4.4c1.4 0 2 .8 2 2v1.8c0 1 .5 1.6 1.4 1.8-.9.2-1.4.8-1.4 1.8v1.8c0 1.2-.6 2-2 2"
            stroke="#D8A657"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (fileKind === 'png') {
    return (
      <span style={wrapStyle} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
          <rect
            x="3"
            y="3.8"
            width="14"
            height="12.4"
            rx="2"
            fill="#4FA8A5"
            fillOpacity="0.2"
            stroke="#4FA8A5"
            strokeWidth="1.45"
          />
          <circle cx="7.4" cy="7.8" r="1.25" fill="#4FA8A5" />
          <path
            d="m4.4 14.4 3.8-3.8 2.6 2.4 2.2-2.2 2.6 3.6"
            stroke="#4FA8A5"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span style={wrapStyle} aria-hidden>
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
        <path
          d="M5.2 2.8h6.6L15.8 6.8v9.6a1.4 1.4 0 0 1-1.4 1.4H5.2a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4Z"
          stroke="var(--ink-2)"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path d="M11.6 2.8v4.2h4.2" stroke="var(--ink-2)" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
