import { useEffect, useState } from 'react';
import s from './inbox.module.css';

type Chapter = {
  id: string;
  time: string;
  title: string;
  summary: string;
};

/**
 * Interactive high-contrast editorial walkthrough player inspired by Linear's
 * Welcome card. Clicking Play steps smoothly across chapters with restrained
 * monochrome geometry; clicking any chapter jumps straight to it.
 */
export function InboxHeroPlayer({
  duration,
  chapters,
}: {
  duration: string;
  chapters: Chapter[];
}) {
  const [playing, setPlaying] = useState(false);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [rate, setRate] = useState<1 | 1.5>(1);

  const active = chapters[chapterIdx] ?? chapters[0];

  useEffect(() => {
    if (!playing || chapters.length === 0) return undefined;
    const stepMs = rate === 1.5 ? 80 : 120;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 2.5;
        if (next >= 100) {
          setChapterIdx((idx) => {
            if (idx + 1 >= chapters.length) {
              setPlaying(false);
              return 0;
            }
            return idx + 1;
          });
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [playing, rate, chapters.length]);

  const totalPct =
    chapters.length > 0
      ? ((chapterIdx + progress / 100) / chapters.length) * 100
      : 0;

  return (
    <div className={s.heroWrap}>
      <div className={s.heroCard} data-playing={playing || undefined}>
        <button
          type="button"
          className={s.heroCanvasBtn}
          aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'}
          onClick={() => setPlaying((v) => !v)}
        >
          <span className={s.heroEmblemStage} aria-hidden>
            <svg width="74" height="74" viewBox="0 0 74 74" fill="none">
              <circle cx="37" cy="37" r="32" fill="#0B0C0E" />
              <line x1="13" y1="39" x2="35" y2="61" stroke="#FFFFFF" strokeWidth="3.8" />
              <line x1="19" y1="30" x2="44" y2="55" stroke="#FFFFFF" strokeWidth="3.8" />
              <line x1="27" y1="22" x2="52" y2="47" stroke="#FFFFFF" strokeWidth="3.8" />
            </svg>
          </span>

          {playing && active ? (
            <span className={s.heroChapterOverlay}>
              <span className={s.heroChapterEyebrow}>
                {String(chapterIdx + 1).padStart(2, '0')} · {active.title}
              </span>
              <span className={s.heroChapterDesc}>{active.summary}</span>
            </span>
          ) : null}
        </button>

        <div className={s.heroBar}>
          <button
            type="button"
            className={s.heroCtrlBtn}
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => setPlaying((v) => !v)}
          >
            {playing ? '❚❚' : '▶'}
          </button>

          <span className={s.heroTime}>{active?.time ?? '00:00'}</span>

          <div
            className={s.heroTrack}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(totalPct)}
          >
            <div className={s.heroTrackFill} style={{ width: `${Math.min(100, totalPct)}%` }} />
          </div>

          <span className={s.heroTime}>{duration}</span>

          <button
            type="button"
            className={s.heroRateBtn}
            aria-label="Toggle playback speed"
            onClick={() => setRate((r) => (r === 1 ? 1.5 : 1))}
          >
            {rate}×
          </button>
        </div>
      </div>

      {chapters.length > 0 ? (
        <div className={s.chapterStrip} role="tablist" aria-label="Walkthrough chapters">
          {chapters.map((ch, idx) => {
            const on = idx === chapterIdx;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={[s.chapterPill, on ? s.chapterPillOn : ''].filter(Boolean).join(' ')}
                onClick={() => {
                  setChapterIdx(idx);
                  setProgress(0);
                  setPlaying(true);
                }}
              >
                <span className={s.chapterTime}>{ch.time}</span>
                <span>{ch.title}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
