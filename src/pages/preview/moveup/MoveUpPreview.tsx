import { useMemo, useState } from 'react';
import type { CotLocale } from '../../../components/cot/types';
import {
  IconBranch,
  IconChat,
  IconFile,
  IconLayers,
  IconLink,
  IconNote,
  IconShield,
  IconTerminal,
} from '../../../components/icons';
import { CascadingMenu, type CascadeGroup } from '../craft/CascadingMenu';
import { CraftComposer } from '../craft/CraftComposer';
import { CraftTree, type CraftTreeNode } from '../craft/CraftTree';
import { MiniLevelDiagram } from '../craft/MiniVisuals';
import { StatusGlyph } from '../craft/StatusGlyph';
import { SurfaceCard } from '../craft/SurfaceCard';
import {
  IMPACT_FILTER_GROUPS,
  LEVEL_SPECS,
  PROFILE_STAGES,
  type WorkLevelId,
} from './fixtures';
import s from './moveup-preview.module.css';

function renderLevelIcon(id: WorkLevelId) {
  switch (id) {
    case 'L1':
      return <IconChat size={14} />;
    case 'L23':
      return <IconTerminal size={14} />;
    case 'L4':
      return <IconLayers size={14} />;
    case 'L5':
      return <IconBranch size={14} />;
  }
}

function renderGroupIcon(id: string) {
  switch (id) {
    case 'conflicts':
      return <IconShield size={14} />;
    case 'downstream':
      return <IconNote size={14} />;
    case 'sources':
      return <IconFile size={14} />;
    default:
      return <IconLink size={14} />;
  }
}

export function MoveUpPreview() {
  const [level, setLevel] = useState<WorkLevelId>('L4');
  const [locale, setLocale] = useState<CotLocale>('zh');
  const [selectedStageId, setSelectedStageId] = useState<string>('st-3');
  const [cp3State, setCp3State] = useState<'idle' | 'proposed' | 'accepted' | 'dismissed'>('proposed');
  const [selectedImpacts, setSelectedImpacts] = useState<Set<string>>(
    () => new Set(['imp-board', 'imp-exec', 'imp-purpose']),
  );

  const activeSpec = LEVEL_SPECS.find((item) => item.id === level) ?? LEVEL_SPECS[2]!;

  const treeNodes: CraftTreeNode[] = useMemo(
    () =>
      PROFILE_STAGES.map((st) => ({
        id: st.id,
        index: st.index,
        label: st.label[locale],
        status: st.id === 'st-3' && cp3State === 'accepted' ? 'active' : st.status,
        hasPatch: st.id === 'st-3' && cp3State === 'proposed',
      })),
    [locale, cp3State],
  );

  const selectedStage = useMemo(
    () => PROFILE_STAGES.find((st) => st.id === selectedStageId) ?? PROFILE_STAGES[0]!,
    [selectedStageId],
  );

  const cascadeGroups: CascadeGroup[] = useMemo(
    () =>
      IMPACT_FILTER_GROUPS.map((g) => ({
        id: g.id,
        icon: renderGroupIcon(g.id),
        label: g.label[locale],
        options: g.options.map((o) => ({
          id: o.id,
          label: o.label,
          meta: o.meta,
          metaTone: o.metaTone,
          description: o.description[locale],
          selectable: o.selectable,
        })),
      })),
    [locale],
  );

  const toggleImpact = (id: string) => {
    setSelectedImpacts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedMutableCount = selectedImpacts.size;
  const selectedLabels = useMemo(
    () =>
      IMPACT_FILTER_GROUPS.flatMap((g) => g.options)
        .filter((o) => selectedImpacts.has(o.id))
        .map((o) => o.label),
    [selectedImpacts],
  );

  return (
    <div className={s.page} lang={locale}>
      <div className={s.container}>
        {/* Quiet top header line */}
        <header className={s.header}>
          <div className={s.titleGroup}>
            <h1 className={s.title}>Move UP</h1>
            <span className={s.subtitle}>
              {locale === 'zh'
                ? '原地升维 · 共享 Linear-grade 暗色交互组件原型'
                : 'In-place elevation · Linear-grade interaction prototype'}
            </span>
          </div>

          <div className={s.headRight}>
            <div className={s.langToggle} role="radiogroup" aria-label="Language">
              {(['zh', 'en'] as CotLocale[]).map((lg) => (
                <button
                  key={lg}
                  type="button"
                  role="radio"
                  aria-checked={locale === lg}
                  className={[s.langBtn, locale === lg ? s.langBtnActive : ''].filter(Boolean).join(' ')}
                  onClick={() => setLocale(lg)}
                >
                  {lg === 'zh' ? '中文' : 'EN'}
                </button>
              ))}
            </div>
            <span className={s.fixtureTag}>Prototype fixture</span>
          </div>
        </header>

        {/* ① Mode Pills + Elevated Composer (Linear Chat | Code reference) */}
        <section className={s.composerSection} aria-label="Move UP composer">
          <CraftComposer
            modes={LEVEL_SPECS.map((sp) => ({
              id: sp.id,
              label: sp.pill[locale],
              icon: renderLevelIcon(sp.id),
            }))}
            activeMode={level}
            onSelectMode={(next) => setLevel(next as WorkLevelId)}
            prompt={activeSpec.prompt[locale]}
            placeholder={locale === 'zh' ? '描述你想推进的工作…' : 'What would you like to build?'}
            shortcutHint="M"
            chips={[
              {
                id: 'agg',
                icon: <IconLayers size={13} />,
                label: activeSpec.aggregateLabel[locale],
                active: level === 'L4' || level === 'L5',
              },
              {
                id: 'ctx',
                icon: <IconBranch size={13} />,
                label:
                  level === 'L5'
                    ? `${activeSpec.contextLabel[locale]} (${selectedMutableCount})`
                    : activeSpec.contextLabel[locale],
              },
            ]}
            onPlus={() => setLevel(level === 'L5' ? 'L4' : 'L5')}
            onSubmit={() => {
              if (level === 'L4') setCp3State((cur) => (cur === 'proposed' ? 'accepted' : 'proposed'));
            }}
          />
          <p className={s.composerNote}>{activeSpec.exampleNote[locale]}</p>
        </section>

        {/* ② Dual-zone interactive showcase: Curved Tree (left) + Cascading Filter Menu (right) */}
        <section className={s.workspaceGrid} aria-label="Stages tree and cascading impact menu">
          <div className={s.treePane}>
            <div className={s.paneHead}>
              <span className={s.paneLabel}>
                {locale === 'zh' ? 'Workflow · 弯折树阶段' : 'Workflow · Curved Stages Tree'}
              </span>
              {cp3State !== 'proposed' ? (
                <button
                  type="button"
                  className={s.subtleLink}
                  onClick={() => {
                    setSelectedStageId('st-3');
                    setCp3State('proposed');
                  }}
                >
                  {locale === 'zh' ? '重置 CP-3 修补' : 'Reset CP-3'}
                </button>
              ) : (
                <span className={s.patchLegend}>
                  {locale === 'zh' ? '• 1 待审修补' : '• 1 patch'}
                </span>
              )}
            </div>

            <CraftTree
              eyebrow={locale === 'zh' ? 'Planning · Aggregate (3)' : 'Planning · Aggregate (3)'}
              parentIcon={<IconLayers size={15} />}
              parentLabel={locale === 'zh' ? '用户画像研发' : 'User Profile R&D'}
              parentMeta="L4"
              nodes={treeNodes}
              selectedId={selectedStageId}
              onSelect={setSelectedStageId}
            />

            {/* Selected stage inspector card */}
            <div className={s.stageInspector}>
              <div className={s.inspectorHead}>
                <StatusGlyph
                  state={
                    selectedStage.id === 'st-3' && cp3State === 'accepted'
                      ? 'active'
                      : selectedStage.status
                  }
                  size={14}
                />
                <span className={s.inspectorIdx}>{selectedStage.index}</span>
                <span className={s.inspectorTitle}>{selectedStage.label[locale]}</span>
                <span className={s.inspectorOwner}>{selectedStage.owner}</span>
              </div>

              <p className={s.inspectorGoal}>
                {selectedStage.id === 'st-3' && cp3State === 'accepted' && selectedStage.revisedGoal
                  ? selectedStage.revisedGoal[locale]
                  : selectedStage.goal[locale]}
              </p>

              <div className={s.inspectorMeta}>
                <span>{locale === 'zh' ? '门禁' : 'Gate'}</span>
                <span className={s.inspectorGate}>{selectedStage.gate[locale]}</span>
              </div>

              {selectedStage.id === 'st-3' && cp3State === 'proposed' && selectedStage.patchNote ? (
                <div className={s.patchBox}>
                  <p className={s.patchCopy}>{selectedStage.patchNote[locale]}</p>
                  <div className={s.patchActions}>
                    <button
                      type="button"
                      className={s.btnSolid}
                      onClick={() => setCp3State('accepted')}
                    >
                      {locale === 'zh' ? '接受修补' : 'Accept patch'}
                    </button>
                    <button
                      type="button"
                      className={s.btnQuiet}
                      onClick={() => setCp3State('dismissed')}
                    >
                      {locale === 'zh' ? '忽略' : 'Dismiss'}
                    </button>
                  </div>
                </div>
              ) : null}

              {selectedStage.id === 'st-3' && cp3State === 'accepted' ? (
                <div className={s.patchApplied}>
                  {locale === 'zh' ? '已按 CP-3 原地修补 Stage 03 目标' : 'Stage 03 goal patched in place (CP-3)'}
                </div>
              ) : null}
            </div>
          </div>

          <div className={s.menuPane}>
            <div className={s.paneHead}>
              <span className={s.paneLabel}>
                {locale === 'zh' ? 'Impact Map · 级联影响面菜单' : 'Impact Map · Cascading Menu'}
              </span>
              <span className={s.selectedCounter}>
                {selectedMutableCount} {locale === 'zh' ? '已勾选' : 'selected'}
              </span>
            </div>

            <div className={s.menuStage}>
              <CascadingMenu
                groups={cascadeGroups}
                searchPlaceholder={locale === 'zh' ? '筛选对象或版本…' : 'Filter objects...'}
                shortcutKey="F"
                selectedIds={selectedImpacts}
                onToggleOption={toggleImpact}
                emptyLabel={locale === 'zh' ? '无匹配对象' : 'No matching objects'}
              />
            </div>

            <div className={s.selectedTray}>
              <div className={s.selectedTrayHead}>
                <span>{locale === 'zh' ? '确认后同步更新以下对象' : 'Scoped write set'}</span>
                <span>{locale === 'zh' ? '只读与降级项已隔离' : 'Read-only isolated'}</span>
              </div>
              {selectedLabels.length > 0 ? (
                <div className={s.selectedPills}>
                  {selectedLabels.map((lbl) => (
                    <span key={lbl} className={s.selectedPill}>
                      {lbl}
                    </span>
                  ))}
                </div>
              ) : (
                <span className={s.selectedEmpty}>
                  {locale === 'zh' ? '未勾选任何可写对象' : 'No mutable objects selected'}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* ③ Explore-Linear 4-card level matrix (with restraint cases built right in) */}
        <section className={s.cardsSection} aria-label="Five forms of digital work">
          <div className={s.paneHead}>
            <span className={s.paneLabel}>
              {locale === 'zh' ? '工作形态边界 · 点击卡片切换' : 'Work Level Boundaries · Click to preview'}
            </span>
          </div>
          <div className={s.levelGrid}>
            {LEVEL_SPECS.map((spec) => (
              <SurfaceCard
                key={spec.id}
                icon={renderLevelIcon(spec.id)}
                visual={<MiniLevelDiagram level={spec.id} />}
                title={spec.cardTitle[locale]}
                description={spec.cardDesc[locale]}
                active={level === spec.id}
                onClick={() => setLevel(spec.id)}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
