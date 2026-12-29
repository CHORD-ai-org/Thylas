import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import s from './craft.module.css';

export function SurfaceCard({
  icon,
  title,
  description,
  visual,
  badge,
  badgeTone,
  active = false,
  muted = false,
  to,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  visual?: ReactNode;
  badge?: string;
  badgeTone?: 'live' | 'muted';
  active?: boolean;
  muted?: boolean;
  to?: string;
  onClick?: () => void;
}) {
  const interactive = Boolean(to || onClick);
  const className = [
    s.surfaceCard,
    interactive ? s.surfaceCardInteractive : '',
    active ? s.surfaceCardActive : '',
    muted ? s.surfaceCardMuted : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <div className={s.cardTop}>
        <span className={s.cardIcon} aria-hidden>
          {icon}
        </span>
        {visual ? <div className={s.cardVisual}>{visual}</div> : null}
        {badge && !visual ? (
          <span className={[s.cardBadge, badgeTone === 'live' ? s.cardBadgeLive : ''].filter(Boolean).join(' ')}>
            {badge}
          </span>
        ) : null}
      </div>

      <div className={s.cardBody}>
        <div className={s.cardTitle}>{title}</div>
        <p className={s.cardDesc}>{description}</p>
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={className}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
        {inner}
      </button>
    );
  }

  return <div className={className}>{inner}</div>;
}
