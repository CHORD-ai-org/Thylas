import { useState } from 'react';
import { IconCheck, IconChevron } from '../icons';
import type { MoveUpCopyLocale, MoveUpStage } from './types';
import s from './moveup.module.css';

const COPY = {
  zh: {
    goal: '目标',
    actor: '负责',
    gate: '门禁',
    patchProposed: 'L5 新发现 · 建议修补',
    patchRevised: '已按 CP-3 修补',
    acceptPatch: '接受修补',
    dismissPatch: '忽略',
    doneLabel: '已完成',
    activeLabel: '进行中',
    pendingLabel: '待启动',
  },
  en: {
    goal: 'Goal',
    actor: 'Owner',
    gate: 'Gate',
    patchProposed: 'L5 discovery · patch proposed',
    patchRevised: 'Patched (CP-3)',
    acceptPatch: 'Accept patch',
    dismissPatch: 'Dismiss',
    doneLabel: 'Done',
    activeLabel: 'Active',
    pendingLabel: 'Pending',
  },
} as const;

export function ThreadStagesBar({
  stages,
  locale,
  onSelectStage,
  selectedStageId,
  onAcceptPatch,
  onDismissPatch,
}: {
  stages: MoveUpStage[];
  locale: MoveUpCopyLocale;
  selectedStageId?: string | null;
  onSelectStage?: (id: string | null) => void;
  onAcceptPatch?: (id: string) => void;
  onDismissPatch?: (id: string) => void;
}) {
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const t = COPY[locale];
  const activeSelected = selectedStageId !== undefined ? selectedStageId : internalSelected;

  const toggleStage = (id: string) => {
    const next = activeSelected === id ? null : id;
    if (onSelectStage) onSelectStage(next);
    else setInternalSelected(next);
  };

  const detailStage = stages.find((st) => st.id === activeSelected) ?? null;

  return (
    <div className={s.stagesWrap}>
      <ol className={s.stagesRail} aria-label={locale === 'zh' ? 'Thread 阶段进度' : 'Thread stages'}>
        {stages.map((st) => {
          const isSelected = activeSelected === st.id;
          const isPatched = st.patchState === 'proposed';
          return (
            <li key={st.id} className={s.stageCell}>
              <button
                type="button"
                className={[
                  s.stageBtn,
                  st.status === 'active' ? s.stageActive : '',
                  st.status === 'done' ? s.stageDone : '',
                  isSelected ? s.stageSelected : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-expanded={isSelected}
                onClick={() => toggleStage(st.id)}
              >
                <span className={s.stageDot} aria-hidden>
                  {st.status === 'done' ? <IconCheck size={10} /> : String(st.index).padStart(2, '0')}
                </span>
                <span className={s.stageTitle}>{st.title}</span>
                {isPatched ? <span className={s.stagePatchDot} title={t.patchProposed} /> : null}
                <span
                  className={[s.stageChev, isSelected ? s.chevronOpen : ''].filter(Boolean).join(' ')}
                  aria-hidden
                >
                  <IconChevron size={10} />
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {detailStage ? (
        <div className={s.stageDetail}>
          <div className={s.stageDetailHead}>
            <span className={s.monoIndex}>{String(detailStage.index).padStart(2, '0')}</span>
            <span className={s.stageDetailTitle}>{detailStage.title}</span>
            <span
              className={
                detailStage.status === 'done'
                  ? s.tagOk
                  : detailStage.status === 'active'
                    ? s.tagAccent
                    : s.tagMuted
              }
            >
              {detailStage.status === 'done'
                ? t.doneLabel
                : detailStage.status === 'active'
                  ? t.activeLabel
                  : t.pendingLabel}
            </span>
            {detailStage.patchState === 'revised' ? (
              <span className={s.tagOk}>{t.patchRevised}</span>
            ) : null}
          </div>

          <div className={s.kvGrid}>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.goal}</span>
              <span className={s.kvVal}>{detailStage.goal}</span>
            </div>
            {detailStage.actor ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.actor}</span>
                <span className={s.kvMono}>{detailStage.actor}</span>
              </div>
            ) : null}
            {detailStage.gate ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.gate}</span>
                <span className={s.kvValMuted}>{detailStage.gate}</span>
              </div>
            ) : null}
          </div>

          {detailStage.patchState === 'proposed' && detailStage.patchNote ? (
            <div className={s.patchCallout}>
              <span className={s.tagWarn}>{t.patchProposed}</span>
              <p className={s.patchText}>{detailStage.patchNote}</p>
              <div className={s.patchActions}>
                <button
                  type="button"
                  className={s.btnPrimarySm}
                  onClick={() => onAcceptPatch?.(detailStage.id)}
                >
                  {t.acceptPatch}
                </button>
                <button
                  type="button"
                  className={s.btnGhostSm}
                  onClick={() => onDismissPatch?.(detailStage.id)}
                >
                  {t.dismissPatch}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
