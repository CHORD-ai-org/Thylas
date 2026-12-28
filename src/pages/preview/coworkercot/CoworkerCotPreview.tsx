import { useEffect, useMemo, useState } from 'react';
import { CoworkerCotTimeline } from '../../../components/cot/CoworkerCotTimeline';
import type { CotCategory, CotDensity, CotItem, CotLocale } from '../../../components/cot/types';
import { COT_SCENARIOS, type ScenarioId } from './fixtures';
import s from './coworkercot.module.css';

type WidthPreset = 'dock' | 'chat' | 'run';
type SurfacePreset = 'paper' | 'surface';

const WIDTH_PX: Record<WidthPreset, number> = {
  dock: 380,
  chat: 680,
  run: 860,
};

const ALL_CATEGORIES: CotCategory[] = [
  'reasoning',
  'task',
  'gsc',
  'component',
  'coworker',
  'gate',
];

const CAT_LABEL: Record<CotLocale, Record<CotCategory, string>> = {
  zh: {
    reasoning: '推理',
    task: '任务',
    gsc: 'GSC 记忆',
    component: '组件',
    coworker: '协作',
    gate: '门禁',
  },
  en: {
    reasoning: 'Reasoning',
    task: 'Task',
    gsc: 'GSC',
    component: 'Component',
    coworker: 'Coworker',
    gate: 'Gate',
  },
};

export function CoworkerCotPreview() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('review');
  const [locale, setLocale] = useState<CotLocale>('zh');
  const [density, setDensity] = useState<CotDensity>('default');
  const [widthPreset, setWidthPreset] = useState<WidthPreset>('chat');
  const [surface, setSurface] = useState<SurfacePreset>('paper');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [enabledCats, setEnabledCats] = useState<Set<CotCategory>>(() => new Set(ALL_CATEGORIES));
  const [approvals, setApprovals] = useState<Record<string, 'approved' | 'rejected'>>({});

  /* Replay simulator (local prototype state only — never calls WAM). */
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [liveTickMs, setLiveTickMs] = useState(400);

  const scenario = useMemo(
    () => COT_SCENARIOS.find((item) => item.id === scenarioId) ?? COT_SCENARIOS[0],
    [scenarioId],
  );

  const filteredItems = useMemo(
    () => (scenario ? scenario.items[locale].filter((item) => enabledCats.has(item.category)) : []),
    [scenario, locale, enabledCats],
  );

  const visibleItems: CotItem[] = useMemo(() => {
    if (replayCount === null) return filteredItems;
    return filteredItems.slice(0, replayCount).map((item, idx, arr) => {
      if (playing && idx === arr.length - 1) {
        return { ...item, status: 'running' };
      }
      return item;
    });
  }, [filteredItems, replayCount, playing]);

  const expandableIds = useMemo(
    () =>
      visibleItems
        .filter((item) => Boolean(item.detail) && item.expandable !== false)
        .map((item) => item.id),
    [visibleItems],
  );

  useEffect(() => {
    if (!playing) return undefined;
    const stepTimer = window.setInterval(() => {
      setReplayCount((prev) => {
        const next = (prev ?? 0) + 1;
        if (next >= filteredItems.length) {
          setPlaying(false);
          return filteredItems.length;
        }
        return next;
      });
      setLiveTickMs(200);
    }, 1150);

    const tickTimer = window.setInterval(() => {
      setLiveTickMs((ms) => ms + 100);
    }, 100);

    return () => {
      window.clearInterval(stepTimer);
      window.clearInterval(tickTimer);
    };
  }, [playing, filteredItems.length]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCategory = (cat: CotCategory) => {
    setEnabledCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        if (next.size > 1) next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const startReplay = () => {
    setLiveTickMs(200);
    if (replayCount === null || replayCount >= filteredItems.length) {
      setReplayCount(1);
    }
    setPlaying(true);
  };

  const stepReplay = () => {
    setPlaying(false);
    setReplayCount((prev) => {
      if (prev === null) return 1;
      return Math.min(prev + 1, filteredItems.length);
    });
  };

  const resetReplay = () => {
    setPlaying(false);
    setReplayCount(null);
    setLiveTickMs(400);
  };

  const handleScenarioChange = (id: ScenarioId) => {
    setScenarioId(id);
    setPlaying(false);
    setReplayCount(null);
    setExpandedIds(new Set());
  };

  const allExpanded = expandableIds.length > 0 && expandableIds.every((id) => expandedIds.has(id));

  return (
    <div className={s.page}>
      <section className={s.toolbar} aria-label="Prototype controls">
        <div className={s.controlRow}>
          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '场景' : 'Scenario'}</span>
            {COT_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className={[s.segBtn, scenarioId === sc.id ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => handleScenarioChange(sc.id)}
              >
                {sc.title[locale]}
              </button>
            ))}
          </div>

          <div className={s.group}>
            <button
              type="button"
              className={s.actionBtn}
              onClick={() => (playing ? setPlaying(false) : startReplay())}
            >
              {playing ? (locale === 'zh' ? '暂停' : 'Pause') : locale === 'zh' ? '回放' : 'Replay'}
            </button>
            <button type="button" className={s.actionBtn} onClick={stepReplay}>
              {locale === 'zh' ? '单步' : 'Step'}
            </button>
            {replayCount !== null ? (
              <button type="button" className={s.actionBtn} onClick={resetReplay}>
                {locale === 'zh' ? '显示全部' : 'Show all'}
              </button>
            ) : null}
            <button
              type="button"
              className={s.actionBtn}
              onClick={() => setExpandedIds(allExpanded ? new Set() : new Set(expandableIds))}
            >
              {allExpanded
                ? locale === 'zh'
                  ? '全部收起'
                  : 'Collapse all'
                : locale === 'zh'
                  ? '全部展开'
                  : 'Expand all'}
            </button>
          </div>
        </div>

        <div className={s.controlRow}>
          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '宽度' : 'Width'}</span>
            {(['dock', 'chat', 'run'] as WidthPreset[]).map((w) => (
              <button
                key={w}
                type="button"
                className={[s.segBtn, widthPreset === w ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => setWidthPreset(w)}
              >
                {w} {WIDTH_PX[w]}
              </button>
            ))}
          </div>

          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '密度' : 'Density'}</span>
            {(['compact', 'default', 'relaxed'] as CotDensity[]).map((d) => (
              <button
                key={d}
                type="button"
                className={[s.segBtn, density === d ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => setDensity(d)}
              >
                {d}
              </button>
            ))}
          </div>

          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '底色' : 'Surface'}</span>
            {(['paper', 'surface'] as SurfacePreset[]).map((sf) => (
              <button
                key={sf}
                type="button"
                className={[s.segBtn, surface === sf ? s.segOn : ''].filter(Boolean).join(' ')}
                onClick={() => setSurface(sf)}
              >
                {sf}
              </button>
            ))}
          </div>

          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '语言' : 'Lang'}</span>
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
          <div className={s.group}>
            <span className={s.groupLabel}>{locale === 'zh' ? '过滤' : 'Filter'}</span>
            {ALL_CATEGORIES.map((cat) => {
              const on = enabledCats.has(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={on}
                  className={[s.filterBtn, on ? s.filterOn : ''].filter(Boolean).join(' ')}
                  onClick={() => toggleCategory(cat)}
                >
                  {CAT_LABEL[locale][cat]}
                </button>
              );
            })}
          </div>
          <span className={s.protoBadge}>
            {locale === 'zh' ? '原型模拟数据 · 未连接 WAM' : 'Prototype fixture · not live WAM'}
          </span>
        </div>
      </section>

      <div className={s.stageOuter}>
        <div
          className={[s.stage, surface === 'surface' ? s.stageSurface : ''].filter(Boolean).join(' ')}
          style={{ maxWidth: `${WIDTH_PX[widthPreset]}px` }}
        >
          {scenario ? <p className={s.stageHint}>{scenario.subtitle[locale]}</p> : null}
          <CoworkerCotTimeline
            items={visibleItems}
            density={density}
            locale={locale}
            expandedIds={expandedIds}
            onToggleExpand={toggleExpand}
            approvalDecisions={approvals}
            onApprovalDecision={(id, decision) =>
              setApprovals((prev) => ({ ...prev, [id]: decision }))
            }
            liveElapsedMs={playing ? liveTickMs : undefined}
          />
        </div>
      </div>
    </div>
  );
}
