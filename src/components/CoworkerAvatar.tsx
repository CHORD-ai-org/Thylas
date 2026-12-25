import { useState, type CSSProperties } from 'react';
import {
  avatarStroke,
  avatarStyleFor,
  isSafeAvatarImageUrl,
  type AvatarConfig,
} from '../lib/coworker-avatar';
import { avatarConfigOf } from '../state/coworkers';
import s from './coworker-avatar.module.css';

type ArchetypeSpec = {
  /** Filled hair/silhouette masses (96×96 coordinate grid). */
  masses: string[];
  /** Negative-space face silhouette in ground colour. */
  face: string;
  /** Primary facial & shoulder contour paths. */
  contours: string[];
  /** Optional fine editorial hatch/collar lines (omitted at <= 28px). */
  details?: string[];
  /** Eyes (filled glyphs). */
  eyes: string[];
};

const FACE_THREE_QUARTER =
  'M52 24c8-6 20-2 24 8 4 8 2 16 2 20l5 4-5 2c-2 6-8 10-14 10-8 0-12-8-12-16 0-12 0-22 4-28z';
const FACE_CALM_FRONT =
  'M35 30c2-8 10-12 17-12s15 4 17 12c2 8 1 18-3 25-3 6-8 10-14 10s-11-4-14-10c-4-7-5-17-3-25z';
const FACE_PROFILE_LEFT =
  'M44 24c-8-4-17 0-20 9-3 7-2 15-2 19l-5 4 5 2c2 6 7 10 13 10 8 0 12-7 13-15 1-11 1-22-4-29z';

const EYES_THREE_QUARTER = [
  'M58 42c4-3 7-3 9 0-4 2-7 2-9 0z',
  'M70 42c2.4-2 4.4-2 6 0-2.4 1.6-4.4 1.6-6 0z',
];
const EYES_FRONT = [
  'M41 43c2.5-2 5.5-2 7.5 0-2.5 1.5-5.5 1.5-7.5 0z',
  'M55.5 43c2.5-2 5.5-2 7.5 0-2.5 1.5-5.5 1.5-7.5 0z',
];
const EYES_PROFILE_LEFT = [
  'M30 42c-2.4-2-4.4-2-6 0 2.4 1.6 4.4 1.6 6 0z',
  'M40 42c-3.5-2.6-6.5-2.6-8.5 0 3.5 1.8 6.5 1.8 8.5 0z',
];

const CONTOURS_THREE_QUARTER = [
  'M58 38c3-1.6 6-1.6 8 0',
  'M76 44l4 10-4 2',
  'M64 58c4 2 8 1 10-2',
  'M56 64c2 4 8 6 12 4',
  'M58 70l-2 9',
  'M42 90c10-5 20-7 29-5 6 1 11 3 15 5',
];
const CONTOURS_FRONT = [
  'M41 38c2.8-1.4 5.5-1.4 8 0',
  'M55 38c2.5-1.4 5.2-1.4 8 0',
  'M52 44v9c0 1.4-1.5 2-3 1.8',
  'M47 60c3 2.2 7 2.2 10 0',
  'M45 69l-1 10',
  'M59 69l1 10',
  'M24 91c9-7 18-10 28-10s19 3 28 10',
];
const CONTOURS_PROFILE_LEFT = [
  'M38 38c-3-1.6-6-1.6-8 0',
  'M22 44l-4 10 4 2',
  'M34 58c-4 2-8 1-10-2',
  'M42 64c-2 4-8 6-12 4',
  'M40 70l2 9',
  'M14 90c5-3 11-5 17-5 10-1 20 1 28 5',
];

/**
 * 12 genuinely distinct editorial portrait archetypes on a 96×96 grid.
 * Diverse silhouettes (windswept, bob, architectural crop, scholar hood, high
 * bun, side profile, parted crop, geometric crest, braided sweep, minimalist).
 */
const ARCHETYPES: readonly ArchetypeSpec[] = [
  // 0: Windswept 3/4 (classic Thylas signature, refined to 96×96)
  {
    masses: [
      'M50 24c-4-12 8-18 18-14 10 4 14 14 12 26l-6-2c0-10-6-16-14-16-6 0-10 4-10 12z',
      'M50 24C34 14 18 16 8 24c12 0 26 6 40 14 2-6 4-10 2-14z',
      'M48 32C30 24 14 28 4 36c16-4 32 0 44 6 2-4 2-8 0-10z',
      'M46 41C28 36 12 42 4 54c16-10 32-6 42-2 2-4 2-8 0-11z',
      'M46 52C32 48 16 56 10 68c14-10 28-8 36-4 2-4 2-8 0-12z',
      'M76 36c6 12 4 26-2 36 2-14 0-24-4-30 2-2 4-4 6-6z',
    ],
    face: FACE_THREE_QUARTER,
    contours: CONTOURS_THREE_QUARTER,
    details: ['M44 82c8 3 16 3 24 0'],
    eyes: EYES_THREE_QUARTER,
  },
  // 1: Sculpted architectural bob (front-facing, serene)
  {
    masses: [
      'M26 42c0-18 11-30 26-30s26 12 26 30v26c-4 3-8 4-12 3V44c-2-10-8-14-14-14s-12 4-14 14v27c-4 1-8 0-12-3V42z',
      'M32 24c12-6 28-6 40 0-8 4-24 6-40 0z',
    ],
    face: FACE_CALM_FRONT,
    contours: CONTOURS_FRONT,
    details: ['M37 82l15 7 15-7'],
    eyes: EYES_FRONT,
  },
  // 2: Geometric high bun / topknot scholar
  {
    masses: [
      'M43 11c0-6 18-6 18 0 0 5-4 8-9 8s-9-3-9-8z',
      'M32 34c1-13 9-20 20-20s19 7 20 20c-5-7-11-11-20-11s-15 4-20 11z',
      'M31 35c-1 9 1 17 4 23 1-7 1-14 2-21z',
      'M73 35c1 9-1 17-4 23-1-7-1-14-2-21z',
    ],
    face: FACE_CALM_FRONT,
    contours: CONTOURS_FRONT,
    details: ['M40 81c7 4 17 4 24 0', 'M46 11h12'],
    eyes: EYES_FRONT,
  },
  // 3: Architectural short crop (front, sharp geometric crown)
  {
    masses: [
      'M33 34c-1-12 7-22 19-22 13 0 21 9 20 22-4-5-9-9-16-10-9-1-16 3-23 10z',
      'M33 27c6-7 16-10 27-8 6 1 10 4 13 8-8-3-22-4-40 0z',
    ],
    face: FACE_CALM_FRONT,
    contours: [
      ...CONTOURS_FRONT,
      'M37 81l15 8 15-8',
    ],
    details: ['M30 88l12-6', 'M74 88l-12-6'],
    eyes: EYES_FRONT,
  },
  // 4: Left-facing quiet profile with swept crest
  {
    masses: [
      'M46 24c4-12-8-18-18-14-10 4-14 14-12 26l6-2c0-10 6-16 14-16 6 0 10 4 10 12z',
      'M46 24c16-10 32-8 42 0-12 0-26 6-40 14-2-6-4-10-2-14z',
      'M48 34c16-7 30-4 40 4-15-3-29 0-40 6-2-4-2-7 0-10z',
      'M48 46c14-4 26 2 34 12-13-7-25-5-34-1-2-4-2-7 0-11z',
    ],
    face: FACE_PROFILE_LEFT,
    contours: CONTOURS_PROFILE_LEFT,
    details: ['M32 82c9 3 18 3 26 0'],
    eyes: EYES_PROFILE_LEFT,
  },
  // 5: Scholar cowl / structured high collar
  {
    masses: [
      'M24 44c0-22 12-34 28-34s28 12 28 34l-6 26c-3-16-3-30-6-39-4-10-10-14-16-14s-12 4-16 14c-3 9-3 23-6 39l-6-26z',
      'M30 78c6-4 14-6 22-6s16 2 22 6l4 13H26l4-13z',
    ],
    face: FACE_CALM_FRONT,
    contours: [
      'M41 38c2.8-1.4 5.5-1.4 8 0',
      'M55 38c2.5-1.4 5.2-1.4 8 0',
      'M52 44v9c0 1.4-1.5 2-3 1.8',
      'M47 60c3 2.2 7 2.2 10 0',
    ],
    details: ['M35 80h34', 'M41 85h22'],
    eyes: EYES_FRONT,
  },
  // 6: Asymmetric sweeping fringe (3/4 right)
  {
    masses: [
      'M48 22c4-11 16-15 26-10 8 4 12 13 10 24l-5-1c0-9-5-15-13-16-10-1-18 6-24 16-3-5-1-10 6-13z',
      'M42 29c-9 6-16 16-18 30 7-10 15-16 24-18-1-5-3-9-6-12z',
      'M46 44c-8 6-14 15-15 26 7-8 14-13 21-15-1-4-3-8-6-11z',
    ],
    face: FACE_THREE_QUARTER,
    contours: CONTOURS_THREE_QUARTER,
    details: ['M48 80l14 7 14-6'],
    eyes: EYES_THREE_QUARTER,
  },
  // 7: Parted academic waves (front)
  {
    masses: [
      'M30 38c-1-16 9-26 22-26 14 0 23 10 22 26-2-6-6-11-12-13 2 4 2 8 1 11-5-7-12-10-21-9-6 1-10 5-12 11z',
      'M30 38c-2 10 0 20 5 26 0-8 0-16 2-22z',
      'M74 38c2 10 0 20-5 26 0-8 0-16-2-22z',
    ],
    face: FACE_CALM_FRONT,
    contours: CONTOURS_FRONT,
    details: ['M42 82c6 4 14 4 20 0'],
    eyes: EYES_FRONT,
  },
  // 8: Minimalist crisp shaved / clean dome silhouette (3/4)
  {
    masses: [
      'M51 20c8-6 20-5 26 4 5 7 5 16 3 24l-3-1c1-8 0-15-4-20-5-6-14-7-20-2-2 2-3 5-3 9l-3-2c0-5 1-9 4-12z',
      'M38 83c9-5 20-7 32-5 6 1 12 4 16 8v5H34l4-8z',
    ],
    face: FACE_THREE_QUARTER,
    contours: [
      'M58 38c3-1.6 6-1.6 8 0',
      'M76 44l4 10-4 2',
      'M64 58c4 2 8 1 10-2',
      'M56 64c2 4 8 6 12 4',
      'M58 70l-2 9',
    ],
    details: ['M46 84h26'],
    eyes: EYES_THREE_QUARTER,
  },
  // 9: Twin-wave editorial crest (left profile)
  {
    masses: [
      'M45 20c-8-8-22-6-27 5-4 8-3 18-1 26l4-1c-1-9 0-18 5-23 5-5 12-5 17 0 2 2 3 5 3 9l4-2c1-6 0-10-5-14z',
      'M49 22c14-5 26 0 34 10-12-3-22 0-31 7-1-6-2-12-3-17z',
      'M51 39c13-2 24 4 30 14-11-5-20-3-29 2-1-6-1-11-1-16z',
    ],
    face: FACE_PROFILE_LEFT,
    contours: CONTOURS_PROFILE_LEFT,
    details: ['M26 83c10 4 20 4 30 0'],
    eyes: EYES_PROFILE_LEFT,
  },
  // 10: Braided twin-plait symmetry (front)
  {
    masses: [
      'M30 36c0-15 10-25 22-25s22 10 22 25c-6-9-13-13-22-13s-16 4-22 13z',
      'M29 44c-3 7-3 16 0 23 3-3 5-6 6-10-2-5-4-9-6-13z',
      'M28 69c-2 6-1 13 2 18 3-3 5-7 5-11-2-3-4-5-7-7z',
      'M75 44c3 7 3 16 0 23-3-3-5-6-6-10 2-5 4-9 6-13z',
      'M76 69c2 6 1 13-2 18-3-3-5-7-5-11 2-3 4-5 7-7z',
    ],
    face: FACE_CALM_FRONT,
    contours: CONTOURS_FRONT,
    details: ['M44 81l8 6 8-6'],
    eyes: EYES_FRONT,
  },
  // 11: Sculpted collar & tall crest (3/4 right)
  {
    masses: [
      'M45 25c0-13 12-20 24-17 10 3 16 12 14 25l-5-1c1-9-3-16-11-18-8-2-15 3-17 11l-5 0z',
      'M43 27c-10 2-19 8-24 17 9-4 17-5 25-3 0-5 0-10-1-14z',
      'M45 43c-8 4-15 11-18 20 8-6 15-8 22-8-1-4-2-8-4-12z',
    ],
    face: FACE_THREE_QUARTER,
    contours: [
      ...CONTOURS_THREE_QUARTER,
      'M44 82l16 8 18-6',
    ],
    details: ['M40 87l14-4'],
    eyes: EYES_THREE_QUARTER,
  },
];

function renderMotif(motif: number) {
  switch (motif) {
    case 0:
      // Corner drafting reticles
      return (
        <g className={s.motif}>
          <path d="M8 16V8h8M88 16V8h-8M8 80v8h8M88 80v8h-8" />
        </g>
      );
    case 1:
      // Subtle meridian arc
      return (
        <g className={s.motif}>
          <circle cx="48" cy="48" r="39" strokeDasharray="3 5" />
        </g>
      );
    case 2:
      // Horizontal baseline & ticks
      return (
        <g className={s.motif}>
          <path d="M10 14h76M10 82h76M18 10v8M78 10v8" />
        </g>
      );
    case 3:
      // Inner gallery framing margin
      return (
        <g className={s.motif}>
          <rect x="7" y="7" width="82" height="82" rx="6" />
        </g>
      );
    case 4:
      // Orbital off-center ring
      return (
        <g className={s.motif}>
          <circle cx="52" cy="44" r="34" />
          <path d="M12 44h10M74 44h10" />
        </g>
      );
    default:
      // Clean minimal (zero background motif)
      return null;
  }
}

function renderMark(mark: number, archetype: number) {
  const isFront = archetype === 1 || archetype === 2 || archetype === 3 || archetype === 5 || archetype === 7 || archetype === 10;
  const isLeft = archetype === 4 || archetype === 9;

  if (mark === 1) {
    // Thin architectural round spectacles
    if (isFront) {
      return (
        <g className={s.line}>
          <circle cx="45" cy="43" r="5.5" />
          <circle cx="59" cy="43" r="5.5" />
          <path d="M50.5 43h3" />
        </g>
      );
    }
    if (isLeft) {
      return (
        <g className={s.line}>
          <circle cx="35" cy="42" r="5" />
          <path d="M24 42h6M40 42h7" />
        </g>
      );
    }
    return (
      <g className={s.line}>
        <circle cx="62" cy="42" r="5" />
        <path d="M55 42h2M67 42h9" />
      </g>
    );
  }

  if (mark === 2) {
    // Crisp rectangular editorial frames
    if (isFront) {
      return (
        <g className={s.line}>
          <rect x="39" y="38.5" width="11" height="8" rx="2" />
          <rect x="54" y="38.5" width="11" height="8" rx="2" />
          <path d="M50 42h4" />
        </g>
      );
    }
    if (isLeft) {
      return (
        <g className={s.line}>
          <rect x="29" y="38" width="11" height="7.5" rx="1.8" />
          <path d="M23 41h6M40 41h7" />
        </g>
      );
    }
    return (
      <g className={s.line}>
        <rect x="57" y="38" width="11" height="7.5" rx="1.8" />
        <path d="M54 41h3M68 41h9" />
      </g>
    );
  }

  if (mark === 3) {
    // Subtle geometric drop stud
    if (isFront) {
      return <circle className={s.eye} cx="35" cy="54" r="1.8" />;
    }
    if (isLeft) {
      return <circle className={s.eye} cx="46" cy="53" r="1.8" />;
    }
    return <circle className={s.eye} cx="52" cy="53" r="1.8" />;
  }

  if (mark === 4) {
    // Quiet architectural lapel/collar pin
    return (
      <g className={s.line}>
        <circle cx="52" cy="84" r="2.2" />
      </g>
    );
  }

  if (mark === 5) {
    // Editorial monocle line accent
    if (isFront) {
      return (
        <g className={s.line}>
          <circle cx="59" cy="43" r="5.5" />
          <path d="M64.5 46v13" strokeDasharray="1.5 2.5" />
        </g>
      );
    }
    return (
      <g className={s.line}>
        <circle cx={isLeft ? 35 : 62} cy="42" r="5.2" />
      </g>
    );
  }

  return null;
}

type Props = {
  id: string;
  /** Optional explicit avatar configuration (overrides stored config). */
  config?: AvatarConfig;
  /** Any CSS colour. Omitted → config.color or derived cover hue. */
  color?: string;
  size?: number;
  className?: string;
};

/**
 * Coworker Avatar (v3.0 Hybrid Editorial Engine).
 * Renders a generated/uploaded portrait when configured, and falls back
 * seamlessly to the 12-archetype Parametric Editorial Vector Engine.
 */
export function CoworkerAvatar({ id, config, color, size = 28, className }: Props) {
  const effectiveConfig = config ?? avatarConfigOf(id);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  const imageUrl =
    effectiveConfig?.mode === 'image' && isSafeAvatarImageUrl(effectiveConfig.imageUrl)
      ? effectiveConfig.imageUrl
      : undefined;

  if (imageUrl && !imgFailed) {
    return (
      <span
        className={[s.imageWrap, className ?? ''].filter(Boolean).join(' ')}
        style={{ width: size, height: size }}
        data-coworker-avatar
        data-avatar-mode="image"
        aria-hidden
      >
        <img
          src={imageUrl}
          alt=""
          width={size}
          height={size}
          className={[s.image, imgLoaded ? s.imageLoaded : ''].filter(Boolean).join(' ')}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  const style = avatarStyleFor(id, effectiveConfig);
  const stroke = avatarStroke(color ?? effectiveConfig?.color, style.hue);
  const spec = ARCHETYPES[style.archetype % ARCHETYPES.length]!;
  const compact = size <= 28;
  const lineClass = compact ? s.lineCompact : s.line;

  return (
    <svg
      className={[s.avatar, className ?? ''].filter(Boolean).join(' ')}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      style={{ '--avatar-stroke': stroke } as CSSProperties}
      data-coworker-avatar
      data-avatar-mode="vector"
      data-avatar-hue={style.hue}
      data-avatar-hair={style.hair}
      data-avatar-accessory={style.accessory}
      data-avatar-archetype={style.archetype}
      aria-hidden
    >
      <rect className={s.ground} x="0" y="0" width="96" height="96" />
      {compact ? null : renderMotif(style.motif)}
      <g className={s.figure}>
        {spec.masses.map((path, i) => (
          <path key={i} d={path} />
        ))}
        <path className={s.face} d={spec.face} />
        <g className={lineClass}>
          {spec.contours.map((path, i) => (
            <path key={i} d={path} />
          ))}
        </g>
        {!compact && spec.details ? (
          <g className={s.fine}>
            {spec.details.map((path, i) => (
              <path key={i} d={path} />
            ))}
          </g>
        ) : null}
        {spec.eyes.map((path, i) => (
          <path key={i} className={s.eye} d={path} />
        ))}
        {renderMark(style.mark, style.archetype)}
      </g>
    </svg>
  );
}
