import { useEffect, useState } from 'react';
import {
  BUILD_PASSES,
  DAY_ENTRIES,
  LINEAGE_VERSIONS,
  STREAM_SECTIONS,
  TIMESCALE_META,
  type HostMode,
  type PreviewLocale,
  type TimescaleId,
} from './fixtures';
import s from './artifact-creation.module.css';

export function ArtifactCreationPreview() {
  const [scale, setScale] = useState<TimescaleId>('seconds');
  const [host, setHost] = useState<HostMode>('detail');
  const [locale, setLocale] = useState<PreviewLocale>('zh');

  /* Seconds timescale: live streaming playback simulator (0..100). */
  const [progress, setProgress] = useState(58);
  const [playing, setPlaying] = useState(false);

  /* Minutes timescale: selected build pass. */
  const [activePassId, setActivePassId] = useState<string>('pass-3');

  /* Days timescale: inline gate sign-off state. */
  const [dayGateApproved, setDayGateApproved] = useState(false);

  /* Weeks timescale: selected lineage version. */
  const [activeVersionId, setActiveVersionId] = useState<string>('v21');

  useEffect(() => {
    if (!playing || scale !== 'seconds') return undefined;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setPlaying(false);
          return 100;
        }
        return Math.min(100, prev + 3);
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [playing, scale]);

  const meta = TIMESCALE_META.find((m) => m.id === scale) ?? TIMESCALE_META[0]!;
  const activePass = BUILD_PASSES.find((p) => p.id === activePassId) ?? BUILD_PASSES[2]!;
  const activeVersion =
    LINEAGE_VERSIONS.find((v) => v.id === activeVersionId) ?? LINEAGE_VERSIONS[3]!;

  const togglePlay = () => {
    if (progress >= 100) {
      setProgress(0);
      setPlaying(true);
    } else {
      setPlaying((v) => !v);
    }
  };

  const renderArtifactHeader = () => {
    const isSecondsDone = progress >= 100;
    const dotTone =
      scale === 'seconds'
        ? isSecondsDone
          ? 'ok'
          : playing
            ? 'live'
            : 'warn'
        : scale === 'days'
          ? dayGateApproved
            ? 'ok'
            : 'warn'
          : 'ok';

    const statusText =
      scale === 'seconds'
        ? isSecondsDone
          ? locale === 'zh'
            ? '已落盘 · 17.8s'
            : 'Settled · 17.8s'
          : `${progress}% · ${((progress / 100) * 17.8).toFixed(1)}s`
        : scale === 'minutes'
          ? `${activePass.step}/04 · ${activePass.elapsed}`
          : scale === 'days'
            ? dayGateApproved
              ? locale === 'zh'
                ? '已冻结 · v1.0'
                : 'Frozen · v1.0'
              : locale === 'zh'
                ? '待确认 · v0.9'
                : 'Needs approval · v0.9'
            : `${activeVersion.version} · ${activeVersion.week}`;

    return (
      <div className={s.shellHead}>
        <div className={s.shellTitleGroup}>
          <span className={s.statusDot} data-tone={dotTone} aria-hidden />
          <span className={s.shellName}>{meta.artifactName}</span>
          <span className={s.shellKind}>{meta.artifactKind[locale]}</span>
        </div>

        <div className={s.shellMeta}>
          <span className={s.monoMeta}>{statusText}</span>
          {scale === 'seconds' ? (
            <>
              <button
                type="button"
                className={s.actionBtn}
                onClick={togglePlay}
                data-artifact-play-toggle
              >
                {playing
                  ? locale === 'zh'
                    ? '暂停'
                    : 'Pause'
                  : progress >= 100
                    ? locale === 'zh'
                      ? '重播'
                      : 'Replay'
                    : locale === 'zh'
                      ? '播放'
                      : 'Play'}
              </button>
              <button
                type="button"
                className={s.actionBtn}
                onClick={() => {
                  setPlaying(false);
                  setProgress(100);
                }}
              >
                {locale === 'zh' ? '直达完成' : 'Finish'}
              </button>
            </>
          ) : null}
          {scale === 'days' ? (
            <button
              type="button"
              className={[s.actionBtn, dayGateApproved ? s.actionBtnOk : s.actionBtnWarn].join(' ')}
              onClick={() => setDayGateApproved((v) => !v)}
              data-artifact-day-approve
            >
              {dayGateApproved
                ? locale === 'zh'
                  ? '✓ 已冻结报告'
                  : '✓ Report frozen'
                : locale === 'zh'
                  ? '批准 14d 基线'
                  : 'Approve 14d'}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  const renderSecondsBody = () => (
    <div className={s.shellBody}>
      <div className={s.progressBar} aria-label="Streaming progress">
        <div className={s.progressFill} style={{ width: `${progress}%` }} />
      </div>
      <div className={s.streamList}>
        {STREAM_SECTIONS.map((sec, idx) => {
          const start = idx * 25;
          const end = (idx + 1) * 25;
          const state: 'pending' | 'drafting' | 'solid' =
            progress >= end ? 'solid' : progress > start ? 'drafting' : 'pending';
          const localRatio =
            state === 'solid'
              ? 1
              : state === 'pending'
                ? 0
                : (progress - start) / 25;
          const visibleLines = Math.max(1, Math.ceil(sec.lines.length * localRatio));

          return (
            <div key={sec.id} className={s.streamBlock} data-state={state}>
              <div className={s.streamBlockHead}>
                <span className={s.streamHeading}>{sec.heading}</span>
                <span className={s.streamState} data-state={state}>
                  {state === 'solid'
                    ? `${locale === 'zh' ? '已落定' : 'settled'} · ${sec.etaSec}`
                    : state === 'drafting'
                      ? locale === 'zh'
                        ? '正在写入…'
                        : 'writing…'
                      : locale === 'zh'
                        ? '等待生成'
                        : 'queued'}
                </span>
              </div>

              {state === 'pending' ? (
                <>
                  <div className={s.skeletonLine} style={{ width: '74%' }} />
                  <div className={s.skeletonLine} style={{ width: '52%' }} />
                </>
              ) : (
                sec.lines.slice(0, visibleLines).map((line, i) => (
                  <div key={i} className={s.streamCodeLine}>
                    {line}
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderMinutesBody = () => (
    <div className={s.shellBody}>
      <div className={s.passRail} role="tablist" aria-label="Build passes">
        {BUILD_PASSES.map((pass) => (
          <button
            key={pass.id}
            type="button"
            role="tab"
            aria-selected={activePassId === pass.id}
            data-build-pass={pass.id}
            className={[s.passBtn, activePassId === pass.id ? s.passBtnOn : ''].join(' ').trim()}
            onClick={() => setActivePassId(pass.id)}
          >
            <div className={s.passStepRow}>
              <span>PASS {pass.step}</span>
              <span>
                {pass.added > 0 ? `+${pass.added}` : ''}
                {pass.removed > 0 ? ` -${pass.removed}` : ''}
              </span>
            </div>
            <span className={s.passTitle}>{pass.title[locale]}</span>
          </button>
        ))}
      </div>

      <div className={s.passDetail}>
        <div className={s.infoBox}>
          <div className={s.infoTitle}>
            {activePass.step} · {activePass.title[locale]}
          </div>
          <p className={s.infoText}>{activePass.summary[locale]}</p>
          <ul className={s.checkList}>
            {activePass.checks[locale].map((c, idx) => (
              <li key={idx} className={s.checkItem}>
                <span className={s.checkMark}>✓</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={s.diffBox} aria-label="Pass diff">
          {activePass.diff.map((line, idx) => (
            <div
              key={idx}
              className={[
                s.diffLine,
                line.kind === 'add' ? s.diffAdd : '',
                line.kind === 'del' ? s.diffDel : '',
              ]
                .join(' ')
                .trim()}
            >
              {line.kind === 'add' ? '+ ' : line.kind === 'del' ? '- ' : '  '}
              {line.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderDaysBody = () => (
    <div className={s.shellBody}>
      <div className={s.dayTimeline}>
        {DAY_ENTRIES.map((day) => {
          const resolvedGate = day.state === 'gate' && dayGateApproved;
          const isGate = day.state === 'gate' && !dayGateApproved;
          return (
            <div
              key={day.id}
              className={[
                s.dayCard,
                isGate ? s.dayCardGate : '',
                resolvedGate ? s.dayCardDone : '',
              ]
                .join(' ')
                .trim()}
            >
              <div className={s.dayRail}>
                <span className={s.dayLabel}>{day.dayLabel}</span>
                <span className={s.dayDate}>{day.date}</span>
              </div>
              <div className={s.dayMain}>
                <div className={s.dayHead}>
                  <span className={s.dayHeadline}>
                    {resolvedGate
                      ? locale === 'zh'
                        ? '已拍板默认参数，报告正式冻结'
                        : 'Default parameter approved — report frozen'
                      : day.headline[locale]}
                  </span>
                  <span className={s.dayActor}>{day.actor}</span>
                </div>
                <ul className={s.checkList}>
                  {day.bullets[locale].map((b, i) => (
                    <li key={i} className={s.checkItem}>
                      <span className={s.checkMark}>{isGate ? '!' : '·'}</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <span className={s.dayDelta}>
                  {resolvedGate
                    ? locale === 'zh'
                      ? '已发布 v1.0 · 已同步至 Workspace Notes'
                      : 'Published v1.0 · synced to Workspace Notes'
                    : day.artifactDelta[locale]}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderWeeksBody = () => (
    <div className={s.shellBody}>
      <div className={s.lineageRail} role="tablist" aria-label="Artifact version lineage">
        {LINEAGE_VERSIONS.map((ver) => (
          <button
            key={ver.id}
            type="button"
            role="tab"
            aria-selected={activeVersionId === ver.id}
            data-lineage-version={ver.id}
            className={[s.lineageNode, activeVersionId === ver.id ? s.lineageNodeOn : '']
              .join(' ')
              .trim()}
            onClick={() => setActiveVersionId(ver.id)}
          >
            <div className={s.lineageTop}>
              <span className={s.lineageVersion}>{ver.version}</span>
              <span>{ver.week}</span>
            </div>
            <span className={s.maturityPill} data-maturity={ver.maturity}>
              {ver.stage[locale]}
            </span>
          </button>
        ))}
      </div>

      <div className={s.infoBox} data-lineage-detail={activeVersion.id}>
        <div className={s.dayHead}>
          <span className={s.infoTitle}>
            {activeVersion.version} · {activeVersion.title[locale]}
          </span>
          <span className={s.monoMeta}>{activeVersion.adoptedBy[locale]}</span>
        </div>
        <p className={s.infoText}>
          <strong>{locale === 'zh' ? '演进触发：' : 'Trigger: '}</strong>
          {activeVersion.trigger[locale]}
        </p>
        <ul className={s.checkList}>
          {activeVersion.changes[locale].map((ch, i) => (
            <li key={i} className={s.checkItem}>
              <span className={s.checkMark}>→</span>
              <span>{ch}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  const artifactCard = (
    <article className={s.artifactShell} data-artifact-scale={scale}>
      {renderArtifactHeader()}
      {scale === 'seconds'
        ? renderSecondsBody()
        : scale === 'minutes'
          ? renderMinutesBody()
          : scale === 'days'
            ? renderDaysBody()
            : renderWeeksBody()}
    </article>
  );

  return (
    <div className={s.page} data-preview-artifacts>
      <header className={s.header}>
        <div className={s.headerCopy}>
          <span className={s.eyebrow}>Preview / Artifact Creation</span>
          <h1 className={s.title}>
            {locale === 'zh' ? 'Artifact 的多时间尺度生成与演进' : 'Artifact Creation Across Timescales'}
          </h1>
          <p className={s.subtitle}>{meta.tagline[locale]}</p>
        </div>

        <div className={s.headerControls}>
          <div className={s.segGroup} role="radiogroup" aria-label="Host mode">
            <button
              type="button"
              className={[s.segBtn, host === 'detail' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => setHost('detail')}
              data-host-mode="detail"
            >
              {locale === 'zh' ? '详情视图' : 'Detail'}
            </button>
            <button
              type="button"
              className={[s.segBtn, host === 'inline' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => setHost('inline')}
              data-host-mode="inline"
            >
              {locale === 'zh' ? '对话内联卡' : 'Inline card'}
            </button>
          </div>

          <div className={s.segGroup} role="radiogroup" aria-label="Locale">
            <button
              type="button"
              className={[s.segBtn, locale === 'zh' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => setLocale('zh')}
            >
              中文
            </button>
            <button
              type="button"
              className={[s.segBtn, locale === 'en' ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* 4 Timescale selector cards */}
      <div className={s.scaleGrid} role="tablist" aria-label="Artifact timescales">
        {TIMESCALE_META.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={scale === item.id}
            data-scale-tab={item.id}
            className={[s.scaleCard, scale === item.id ? s.scaleCardOn : ''].join(' ').trim()}
            onClick={() => {
              setScale(item.id);
              setPlaying(false);
            }}
          >
            <div className={s.scaleCardTop}>
              <span className={s.scaleLabel}>{item.label[locale]}</span>
              <span className={s.scaleSpan}>{item.span[locale]}</span>
            </div>
            <span className={s.scaleFile}>{item.artifactName}</span>
          </button>
        ))}
      </div>

      {/* Main interactive stage */}
      <div className={s.stageWrap}>
        {host === 'inline' ? (
          <div className={s.stageInlineHost}>
            <div className={s.inlineChatBubble}>
              <span className={s.inlineAuthor}>Protocol Reviewer · Thread</span>
              <p className={s.inlineProse}>
                {locale === 'zh'
                  ? `已同步更新 ${meta.artifactName}，可在下方直接追踪进度、切换版本或点击批准。`
                  : `Updated ${meta.artifactName} below — inspect progress, scrub passes, or sign off inline.`}
              </p>
              {artifactCard}
            </div>
          </div>
        ) : (
          artifactCard
        )}

        <div className={s.principleBar}>
          <span className={s.principleTag}>
            {locale === 'zh' ? '本尺度设计原则' : 'Design principle'}
          </span>
          <span>{meta.principle[locale]}</span>
        </div>
      </div>
    </div>
  );
}
