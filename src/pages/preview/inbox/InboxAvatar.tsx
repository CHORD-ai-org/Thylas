import { CoworkerAvatar } from '../../../components/CoworkerAvatar';
import { IconLink, IconOverview } from '../../../components/icons';
import type { InboxItem } from './types';
import s from './inbox-preview.module.css';

function ThylasEmblem({ size }: { size: number }) {
  return (
    <span
      className={s.emblemCircle}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <circle cx="20" cy="20" r="19" fill="var(--pv-ink)" />
        <line x1="7" y1="21" x2="21" y2="35" stroke="var(--pv-ground)" strokeWidth="2.4" />
        <line x1="11" y1="16" x2="26" y2="31" stroke="var(--pv-ground)" strokeWidth="2.4" />
        <line x1="16" y1="12" x2="31" y2="27" stroke="var(--pv-ground)" strokeWidth="2.4" />
        <text
          x="21.5"
          y="23"
          textAnchor="middle"
          fill="var(--pv-ground)"
          fontSize="16"
          fontWeight="600"
          fontFamily="var(--ui)"
        >
          τ
        </text>
      </svg>
    </span>
  );
}

function ServiceGlyph({ service, size }: { service: 'gcal' | 'github' | 'notion'; size: number }) {
  const iconSize = Math.round(size * 0.56);
  if (service === 'gcal') return <IconOverview size={iconSize} />;
  if (service === 'github') {
    return (
      <svg width={iconSize} height={iconSize} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
        <path d="M8 1.5a6.5 6.5 0 0 0-2.06 12.67c.33.06.45-.14.45-.31v-1.1c-1.82.4-2.2-.88-2.2-.88-.3-.76-.73-.96-.73-.96-.6-.4.04-.4.04-.4.66.05 1 .68 1 .68.59 1 1.54.72 1.92.55.06-.43.23-.72.42-.89-1.45-.17-2.98-.73-2.98-3.23 0-.71.26-1.3.68-1.75-.07-.17-.3-.83.06-1.73 0 0 .55-.18 1.8.67a6.27 6.27 0 0 1 3.28 0c1.25-.85 1.8-.67 1.8-.67.36.9.13 1.56.06 1.73.42.45.68 1.04.68 1.75 0 2.51-1.53 3.06-2.99 3.22.24.21.44.61.44 1.22v1.81c0 .17.12.37.45.31A6.5 6.5 0 0 0 8 1.5Z" />
      </svg>
    );
  }
  return <IconLink size={iconSize} />;
}

/**
 * Geometric avatar grammar for 0.1s channel recognition:
 * - official:  solid circle brand mark
 * - coworker:  single editorial circular CoworkerAvatar
 * - coworkers: overlapping dual circular avatars (Crew)
 * - human:     cool-neutral circular initials
 * - external:  rounded-square service badge (square = software, circle = actor)
 */
export function InboxAvatar({ item, size = 28 }: { item: InboxItem; size?: number }) {
  if (item.channel === 'official') {
    return <ThylasEmblem size={size} />;
  }

  if (item.channel === 'coworker') {
    const id = item.sender.coworkerIds?.[0] ?? 'cw-reviewer';
    return (
      <span className={s.circleAvatar} style={{ width: size, height: size }}>
        <CoworkerAvatar id={id} size={size} />
      </span>
    );
  }

  if (item.channel === 'coworkers') {
    const ids = item.sender.coworkerIds ?? ['cw-reviewer', 'cw-scribe'];
    const inner = Math.round(size * 0.72);
    return (
      <span className={s.clusterAvatar} style={{ width: size, height: size }} aria-hidden>
        <span className={s.clusterBack} style={{ width: inner, height: inner }}>
          <CoworkerAvatar id={ids[1] ?? ids[0] ?? 'cw-scribe'} size={inner} />
        </span>
        <span className={s.clusterFront} style={{ width: inner, height: inner }}>
          <CoworkerAvatar id={ids[0] ?? 'cw-reviewer'} size={inner} />
        </span>
      </span>
    );
  }

  if (item.channel === 'external') {
    return (
      <span
        className={s.externalSquare}
        style={{ width: size, height: size }}
        aria-hidden
      >
        <ServiceGlyph service={item.sender.service ?? 'gcal'} size={size} />
      </span>
    );
  }

  return (
    <span
      className={s.humanCircle}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {item.sender.initials ?? item.sender.name.slice(0, 2).toUpperCase()}
    </span>
  );
}
