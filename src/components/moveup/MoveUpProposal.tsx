import { useState } from 'react';
import { IconCheck, IconChevron } from '../icons';
import { ImpactMapList } from './ImpactMapList';
import type { MoveUpCopyLocale, MoveUpPhase, MoveUpProposalModel } from './types';
import s from './moveup.module.css';

const COPY = {
  zh: {
    detectKicker: 'DETECT · 责任边界信号',
    proposeKicker: 'MOVE UP PROPOSAL',
    reason: '原因',
    attach: '装配',
    stages: '阶段',
    impact: '影响面',
    gate: '门禁',
    pending: 'pending',
    protoNote: '原型模拟 · 未连接 WAM',
    dismissedNote: '已保持在原层级，未挂载新组件',
    restore: '重新打开提案',
    inspect: '查看锚定详情',
    moveDown: 'Move Down · 回落',
    showProposal: '展开升维提案',
  },
  en: {
    detectKicker: 'DETECT · boundary signal',
    proposeKicker: 'MOVE UP PROPOSAL',
    reason: 'Why',
    attach: 'Attach',
    stages: 'Stages',
    impact: 'Impact',
    gate: 'Gate',
    pending: 'pending',
    protoNote: 'Simulated · not live WAM',
    dismissedNote: 'Kept at current level — no components attached',
    restore: 'Re-open proposal',
    inspect: 'Inspect',
    moveDown: 'Move Down',
    showProposal: 'Open proposal',
  },
} as const;

export function MoveUpProposal({
  proposal,
  phase,
  locale,
  selectedImpactIds,
  onToggleImpact,
  onConfirm,
  onDismiss,
  onOpenProposal,
  onMoveDown,
}: {
  proposal: MoveUpProposalModel;
  phase: MoveUpPhase;
  locale: MoveUpCopyLocale;
  selectedImpactIds: ReadonlySet<string>;
  onToggleImpact?: (id: string) => void;
  onConfirm?: () => void;
  onDismiss?: () => void;
  onOpenProposal?: () => void;
  onMoveDown?: () => void;
}) {
  const t = COPY[locale];
  const [inspectAnchored, setInspectAnchored] = useState(false);

  if (phase === 'detect') {
    return (
      <div className={s.detectRow}>
        <span className={s.detectSignal}>↑ {t.detectKicker}</span>
        <span className={s.detectText}>{proposal.reason}</span>
        <button type="button" className={s.linkAction} onClick={onOpenProposal}>
          {t.showProposal}
        </button>
      </div>
    );
  }

  if (phase === 'dismissed') {
    return (
      <div className={s.receiptRow}>
        <span className={s.kvMono}>
          {proposal.fromLevel}
        </span>
        <span className={s.receiptMuted}>{t.dismissedNote}</span>
        <button type="button" className={s.linkAction} onClick={onOpenProposal}>
          {t.restore}
        </button>
      </div>
    );
  }

  if (phase === 'moved_down') {
    return (
      <div className={s.receiptRow}>
        <span className={s.kvMono}>
          {proposal.toLevel} → {proposal.fromLevel}
        </span>
        <span className={s.receiptMuted}>{proposal.movedDownSummary}</span>
        <button type="button" className={s.linkAction} onClick={onOpenProposal}>
          {t.restore}
        </button>
      </div>
    );
  }

  if (phase === 'anchored') {
    return (
      <div className={s.anchoredWrap}>
        <div className={s.receiptRow}>
          <span className={s.anchoredIcon} aria-hidden>
            <IconCheck size={12} />
          </span>
          <span className={s.receiptMain}>
            {proposal.fromLevel} → {proposal.toLevel}
          </span>
          <span className={s.receiptMuted}>{proposal.anchoredSummary}</span>
          <button
            type="button"
            className={s.receiptToggle}
            aria-expanded={inspectAnchored}
            onClick={() => setInspectAnchored((v) => !v)}
          >
            {t.inspect}
            <span className={[s.chevron, inspectAnchored ? s.chevronOpen : ''].filter(Boolean).join(' ')} aria-hidden>
              <IconChevron size={10} />
            </span>
          </button>
          <button type="button" className={s.linkAction} onClick={onMoveDown}>
            {t.moveDown}
          </button>
        </div>

        {inspectAnchored ? (
          <div className={s.anchoredDetail}>
            {proposal.componentsAdded.length > 0 ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.attach}</span>
                <span className={s.kvMono}>{proposal.componentsAdded.join(' · ')}</span>
              </div>
            ) : null}
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.gate}</span>
              <span className={s.kvValMuted}>{proposal.gateRule}</span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const impactCount = proposal.impactItems
    ? proposal.impactItems.filter((i) => i.selectable && selectedImpactIds.has(i.id)).length
    : 0;
  const confirmDisabled = Boolean(proposal.impactItems && impactCount === 0);

  return (
    <section
      className={s.proposal}
      aria-label={locale === 'zh' ? 'Move UP 升维提案' : 'Move UP proposal'}
    >
      <div className={s.proposalHead}>
        <span className={s.proposalKicker}>↑ {t.proposeKicker}</span>
        <span className={s.levelTokenActive}>
          {proposal.fromLevel} → {proposal.toLevel}
        </span>
        <span className={s.proposalTarget}>{proposal.targetLabel}</span>
        <span className={s.tagAccent}>{t.pending}</span>
      </div>

      <div className={s.kvGrid}>
        <div className={s.kvPair}>
          <span className={s.kvKey}>{t.reason}</span>
          <span className={s.kvVal}>{proposal.reason}</span>
        </div>

        <div className={s.kvPair}>
          <span className={s.kvKey}>{t.attach}</span>
          <span className={s.kvMonoList}>
            {proposal.componentsAdded.map((comp) => (
              <span key={comp} className={s.compChip}>
                + {comp}
              </span>
            ))}
          </span>
        </div>

        {proposal.stages && proposal.stages.length > 0 ? (
          <div className={s.kvPair}>
            <span className={s.kvKey}>{t.stages}</span>
            <ol className={s.previewStageList}>
              {proposal.stages.map((st) => (
                <li key={st.id} className={s.previewStageRow}>
                  <span className={s.monoIndex}>{String(st.index).padStart(2, '0')}</span>
                  <span className={s.previewStageTitle}>{st.title}</span>
                  <span className={s.previewStageGoal}>{st.goal}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {proposal.impactItems && proposal.impactItems.length > 0 ? (
          <div className={s.kvPair}>
            <span className={s.kvKey}>{t.impact}</span>
            <ImpactMapList
              items={proposal.impactItems}
              selectedIds={selectedImpactIds}
              onToggle={onToggleImpact}
              locale={locale}
            />
          </div>
        ) : null}

        <div className={s.kvPair}>
          <span className={s.kvKey}>{t.gate}</span>
          <span className={s.kvValMuted}>{proposal.gateRule}</span>
        </div>
      </div>

      <div className={s.actionBar}>
        <button
          type="button"
          className={s.btnPrimary}
          disabled={confirmDisabled}
          onClick={onConfirm}
        >
          {proposal.impactItems
            ? `${proposal.confirmLabel} (${impactCount})`
            : proposal.confirmLabel}
        </button>
        <button type="button" className={s.btnGhost} onClick={onDismiss}>
          {proposal.dismissLabel}
        </button>
        <span className={s.protoNote}>{t.protoNote}</span>
      </div>
    </section>
  );
}
