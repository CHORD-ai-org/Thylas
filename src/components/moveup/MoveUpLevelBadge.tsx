import { useState } from 'react';
import { IconChevron, IconLayers } from '../icons';
import type { AggregateMemberRef, MoveUpCopyLocale, WorkLevel } from './types';
import s from './moveup.module.css';

export function MoveUpLevelBadge({
  level,
  previousLevel,
  members,
  locale,
  showMembersDefault = false,
}: {
  level: WorkLevel;
  previousLevel?: WorkLevel;
  members?: AggregateMemberRef[];
  locale: MoveUpCopyLocale;
  showMembersDefault?: boolean;
}) {
  const [open, setOpen] = useState(showMembersDefault);
  const hasMembers = Boolean(members && members.length > 0);
  const transitioned = previousLevel && previousLevel !== level;

  return (
    <div className={s.badgeWrap}>
      <div className={s.badgeRow}>
        <span className={[s.levelToken, level === 'L4' || level === 'L5' ? s.levelActive : ''].filter(Boolean).join(' ')}>
          {transitioned ? `${previousLevel} → ${level}` : level}
        </span>

        {hasMembers ? (
          <button
            type="button"
            className={s.aggToggle}
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            <IconLayers size={12} />
            <span>
              Aggregate ({members?.length ?? 0})
            </span>
            <span className={[s.chevron, open ? s.chevronOpen : ''].filter(Boolean).join(' ')} aria-hidden>
              <IconChevron size={11} />
            </span>
          </button>
        ) : null}
      </div>

      {open && members && members.length > 0 ? (
        <ul className={s.memberPopover} aria-label={locale === 'zh' ? 'Aggregate 成员组件' : 'Aggregate members'}>
          {members.map((m) => (
            <li key={m.id} className={s.memberRow}>
              <span className={s.memberRole}>{m.role}</span>
              <span className={s.memberKind}>{m.componentKind}</span>
              <span
                className={
                  m.status === 'degraded'
                    ? s.tagWarn
                    : m.status === 'attached'
                      ? s.tagOk
                      : s.tagMuted
                }
              >
                {m.status}
              </span>
              {!m.required ? (
                <span className={s.memberOpt}>{locale === 'zh' ? '可选' : 'opt'}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
