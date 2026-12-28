import { IconFile, IconLink, IconNote } from '../icons';
import type { ImpactItem, MoveUpCopyLocale } from './types';
import s from './moveup.module.css';

const REL_LABEL: Record<MoveUpCopyLocale, Record<ImpactItem['relation'], string>> = {
  zh: {
    source: '源数据',
    downstream: '下游依赖',
    conflict: '版本冲突',
    readonly: '只读参考',
  },
  en: {
    source: 'source',
    downstream: 'downstream',
    conflict: 'conflict',
    readonly: 'read-only',
  },
};

function renderKindIcon(kind: ImpactItem['kind']) {
  if (kind === 'note' || kind === 'doc') return <IconNote size={13} />;
  if (kind === 'connector') return <IconLink size={13} />;
  return <IconFile size={13} />;
}

export function ImpactMapList({
  items,
  selectedIds,
  onToggle,
  disabled = false,
  locale,
}: {
  items: ImpactItem[];
  selectedIds: ReadonlySet<string>;
  onToggle?: (id: string) => void;
  disabled?: boolean;
  locale: MoveUpCopyLocale;
}) {
  const selectableCount = items.filter((i) => i.selectable).length;
  const chosenCount = items.filter((i) => i.selectable && selectedIds.has(i.id)).length;

  return (
    <div className={s.impactWrap}>
      <div className={s.impactSummary}>
        <span>
          {locale === 'zh'
            ? `已纳入 ${chosenCount} / ${selectableCount} 个待改对象`
            : `${chosenCount} of ${selectableCount} mutable objects selected`}
        </span>
        <span className={s.impactLegend}>
          {locale === 'zh' ? '只读或降级对象不会写入' : 'Read-only & degraded stay untouched'}
        </span>
      </div>

      <ul className={s.impactList}>
        {items.map((item) => {
          const checked = item.selectable && selectedIds.has(item.id);
          const relTone =
            item.relation === 'conflict'
              ? s.tagError
              : item.degraded || item.relation === 'readonly'
                ? s.tagWarn
                : s.tagMuted;

          return (
            <li
              key={item.id}
              className={[
                s.impactRow,
                item.selectable && !checked ? s.impactExcluded : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <label className={[s.impactLabel, item.selectable && !disabled ? s.impactClickable : ''].filter(Boolean).join(' ')}>
                <input
                  type="checkbox"
                  className={s.impactCheck}
                  checked={checked}
                  disabled={!item.selectable || disabled}
                  onChange={() => onToggle?.(item.id)}
                />
                <span className={s.impactIcon} aria-hidden>
                  {renderKindIcon(item.kind)}
                </span>
                <span className={s.impactBody}>
                  <span className={s.impactTop}>
                    <span className={s.impactName}>{item.name}</span>
                    {item.revision ? (
                      <span className={s.kvMono}>
                        {item.revision}
                        {item.driftedTo ? (
                          <span className={s.tagWarn}> → {item.driftedTo}</span>
                        ) : null}
                      </span>
                    ) : null}
                    <span className={relTone}>{REL_LABEL[locale][item.relation]}</span>
                    {item.degraded ? <span className={s.tagWarn}>degraded</span> : null}
                  </span>
                  <span className={s.impactReason}>{item.reason}</span>
                  {item.plannedChange ? (
                    <span className={s.impactChange}>{item.plannedChange}</span>
                  ) : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
