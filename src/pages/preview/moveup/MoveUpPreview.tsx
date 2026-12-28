import { useMemo, useState } from 'react';
import { CoworkerCotTimeline } from '../../../components/cot/CoworkerCotTimeline';
import type { CotLocale } from '../../../components/cot/types';
import { MoveUpLevelBadge } from '../../../components/moveup/MoveUpLevelBadge';
import { MoveUpProposal } from '../../../components/moveup/MoveUpProposal';
import { ThreadStagesBar } from '../../../components/moveup/ThreadStagesBar';
import type { MoveUpPhase, MoveUpStage } from '../../../components/moveup/types';
import { MOVEUP_SAMPLES, type MoveUpSampleId } from './fixtures';
import s from './moveup-preview.module.css';

type WidthPreset = 'chat' | 'wide';

const WIDTH_PX: Record<WidthPreset, number> = {
  chat: 680,
  wide: 860,
};

const PHASE_STEPS: Array<{ id: MoveUpPhase; label: Record<CotLocale, string> }> = [
  { id: 'detect', label: { zh: 'Detect', en: 'Detect' } },
  { id: 'propose', label: { zh: 'Propose', en: 'Propose' } },
  { id: 'anchored', label: { zh: 'Anchor', en: 'Anchor' } },
  { id: 'moved_down', label: { zh: 'Move Down', en: 'Move Down' } },
];

export function MoveUpPreview() {
  const [sampleId, setSampleId] = useState<MoveUpSampleId>('l4');
  const [locale, setLocale] = useState<CotLocale>('zh');
  const [widthPreset, setWidthPreset] = useState<WidthPreset>('wide');
  const [phase, setPhase] = useState<MoveUpPhase>('propose');
  const [cp3Injected, setCp3Injected] = useState(false);
  const [cp3Resolved, setCp3Resolved] = useState<'accepted' | 'dismissed' | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [selectedImpactIds, setSelectedImpactIds] = useState<Set<string>>(
    () => new Set(['imp-2', 'imp-3']),
  );

  const sample = useMemo(
    () => MOVEUP_SAMPLES.find((item) => item.id === sampleId) ?? MOVEUP_SAMPLES[0],
    [sampleId],
  );

  const proposal = sample?.proposal?.[locale];
  const cotItems = sample?.cotItems?.[locale];

  const liveStages: MoveUpStage[] | undefined = useMemo(() => {
    if (!proposal?.stages) return undefined;
    const patch = sample?.cp3Patch?.[locale];
    if (!cp3Injected || !patch) return proposal.stages;
    return proposal.stages.map((st) => {
      if (st.id !== patch.stageId) return st;
      if (cp3Resolved === 'accepted') {
        return { ...st, goal: patch.revisedGoal, patchState: 'revised' as const };
      }
      if (cp3Resolved === 'dismissed') {
        return st;
      }
      return { ...st, patchState: 'proposed' as const, patchNote: patch.note };
    });
  }, [proposal?.stages, sample?.cp3Patch, locale, cp3Injected, cp3Resolved]);

  const activeMembers = useMemo(() => {
    if (!sample) return [];
    if (phase === 'anchored' && sample.attachedMembers) {
      return [...sample.baseMembers, ...sample.attachedMembers];
    }
    return sample.baseMembers;
  }, [sample, phase]);

  const currentLevel =
    proposal && phase === 'anchored'
      ? proposal.toLevel
      : proposal?.fromLevel ?? 'L1';

  const switchSample = (id: MoveUpSampleId) => {
    setSampleId(id);
    setPhase('propose');
    setCp3Injected(false);
    setCp3Resolved(null);
    setSelectedStageId(null);
    setSelectedImpactIds(new Set(['imp-2', 'imp-3']));
  };

  const toggleImpact = (id: string) => {
    setSelectedImpactIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const triggerCp3 = () => {
    setPhase('anchored');
    setCp3Injected(true);
    setCp3Resolved(null);
    setSelectedStageId(sample?.cp3Patch?.[locale].stageId ?? 'st-3');
  };

  if (!sample) return null;

  return (
    <div className={s.page}>
      <section className={s.toolbar} aria-label="Move UP prototype controls">
        <div className={s.controlRow}>
          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '样本' : 'Sample'}</span>
            {MOVEUP_SAMPLES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={[s.segBtn, sampleId === item.id ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => switchSample(item.id)}
              >
                {item.tabLabel[locale]}
              </button>
            ))}
          </div>

          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '宽度' : 'Width'}</span>
            {(['chat', 'wide'] as WidthPreset[]).map((w) => (
              <button
                key={w}
                type="button"
                className={[s.segBtn, widthPreset === w ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => setWidthPreset(w)}
              >
                {w} {WIDTH_PX[w]}
              </button>
            ))}
            <span className={s.divider} />
            {(['zh', 'en'] as CotLocale[]).map((lg) => (
              <button
                key={lg}
                type="button"
                className={[s.segBtn, locale === lg ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => setLocale(lg)}
              >
                {lg === 'zh' ? '中文' : 'EN'}
              </button>
            ))}
          </div>
        </div>

        <div className={s.controlRow}>
          {proposal ? (
            <div className={s.group}>
              <span className={s.groupLabel}>{locale === 'zh' ? '协议阶段' : 'Protocol'}</span>
              {PHASE_STEPS.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  className={[s.segBtn, phase === step.id ? s.segOn : ''].filter(Boolean).join(' ')}
                  onClick={() => setPhase(step.id)}
                >
                  {step.label[locale]}
                </button>
              ))}
              {sampleId === 'l4' ? (
                <button
                  type="button"
                  className={s.actionBtn}
                  onClick={triggerCp3}
                >
                  {locale === 'zh' ? '模拟 L5 新发现 (CP-3)' : 'Trigger L5 discovery (CP-3)'}
                </button>
              ) : null}
            </div>
          ) : (
            <span className={s.groupLabel}>
              {locale === 'zh'
                ? '本样本展示何时「不触发」Move UP'
                : 'Illustrates when Move UP stays silent'}
            </span>
          )}

          <span className={s.protoBadge}>
            {locale === 'zh' ? '原型模拟 · 未连接 WAM' : 'Prototype fixture · not live WAM'}
          </span>
        </div>
      </section>

      <div className={s.stageOuter}>
        <article
          className={s.canvas}
          style={{ maxWidth: `${WIDTH_PX[widthPreset]}px` }}
          lang={locale}
        >
          {/* Quiet Thread Header + optional in-place Stage Rail after Anchor */}
          <header className={s.threadHead}>
            <div className={s.threadHeadRow}>
              <h1 className={s.threadTitle}>{sample.threadTitle[locale]}</h1>
              <MoveUpLevelBadge
                level={currentLevel}
                previousLevel={phase === 'anchored' && proposal ? proposal.fromLevel : undefined}
                members={activeMembers}
                locale={locale}
              />
            </div>

            {phase === 'anchored' && liveStages && liveStages.length > 0 ? (
              <ThreadStagesBar
                stages={liveStages}
                locale={locale}
                selectedStageId={selectedStageId}
                onSelectStage={setSelectedStageId}
                onAcceptPatch={() => setCp3Resolved('accepted')}
                onDismissPatch={() => setCp3Resolved('dismissed')}
              />
            ) : null}
          </header>

          {/* Simulated Thread dialogue */}
          <div className={s.turnUser}>
            <span className={s.turnRole}>{locale === 'zh' ? 'You' : 'You'}</span>
            <p className={s.userText}>{sample.userPrompt[locale]}</p>
          </div>

          <div className={s.turnAssistant}>
            <span className={s.turnRole}>Coworker</span>

            {cotItems && cotItems.length > 0 ? (
              <div className={s.cotSlot}>
                <CoworkerCotTimeline items={cotItems} density="compact" locale={locale} />
              </div>
            ) : null}

            <p className={s.assistantText}>{sample.assistantIntro[locale]}</p>

            {proposal ? (
              <MoveUpProposal
                proposal={proposal}
                phase={phase}
                locale={locale}
                selectedImpactIds={selectedImpactIds}
                onToggleImpact={toggleImpact}
                onConfirm={() => setPhase('anchored')}
                onDismiss={() => setPhase('dismissed')}
                onOpenProposal={() => setPhase('propose')}
                onMoveDown={() => setPhase('moved_down')}
              />
            ) : null}

            {sample.restraintCards ? (
              <div className={s.restraintList}>
                {sample.restraintCards[locale].map((card) => (
                  <div key={card.id} className={s.restraintItem}>
                    <div className={s.restraintTop}>
                      <span className={s.restraintLevel}>{card.level}</span>
                      <span className={s.restraintPrompt}>{card.prompt}</span>
                    </div>
                    {card.cot ? (
                      <div className={s.restraintCot}>
                        <CoworkerCotTimeline items={card.cot} density="compact" locale={locale} />
                      </div>
                    ) : null}
                    <p className={s.restraintOutcome}>{card.outcome}</p>
                    <div className={s.restraintVerdictRow}>
                      <span className={s.restraintVerdict}>{card.verdict}</span>
                      <span className={s.restraintWhy}>{card.whyNotMoveUp}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </article>
      </div>
    </div>
  );
}
