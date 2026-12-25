import { useMemo, useState } from 'react';
import {
  buildHeatmap,
  formatHeatmapDate,
  type ActivityEvent,
  type HeatmapDay,
} from '../lib/activity-heatmap';
import s from './contribution-heatmap.module.css';

const LEVEL_CLASSES = ['', s.lvl1, s.lvl2, s.lvl3, s.lvl4] as const;

function describeDay(day: HeatmapDay): string {
  const date = formatHeatmapDate(day.dateMs);
  if (day.total === 0) return `No recorded activity on ${date}`;
  const parts = [
    day.breakdown.thread > 0
      ? `${day.breakdown.thread} thread turn${day.breakdown.thread === 1 ? '' : 's'}`
      : null,
    day.breakdown.note > 0
      ? `${day.breakdown.note} note update${day.breakdown.note === 1 ? '' : 's'}`
      : null,
    day.breakdown.coworker > 0
      ? `${day.breakdown.coworker} coworker event${day.breakdown.coworker === 1 ? '' : 's'}`
      : null,
    day.breakdown.workspace > 0
      ? `${day.breakdown.workspace} workspace touch${day.breakdown.workspace === 1 ? '' : 'es'}`
      : null,
  ].filter((p): p is string => p !== null);
  return `${day.total} contribution${day.total === 1 ? '' : 's'} on ${date} · ${parts.join(', ')}`;
}

/**
 * GitHub-style 52-week Contribution Heatmap primitive.
 * Pure presentational component over `ActivityEvent[]` — zero domain store coupling.
 */
export function ContributionHeatmap({ events }: { events: readonly ActivityEvent[] }) {
  const [palette, setPalette] = useState<'ember' | 'moss'>('moss');
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const model = useMemo(() => buildHeatmap(events, Date.now(), 52), [events]);

  const selectedDay = useMemo(
    () => (selectedKey ? model.weeks.flat().find((d) => d.dateKey === selectedKey) ?? null : null),
    [model.weeks, selectedKey],
  );

  const activeReadout = hovered ?? selectedDay;

  return (
    <section
      className={s.card}
      data-palette={palette}
      data-contribution-heatmap
      aria-label="Contribution activity heatmap"
    >
      <div className={s.head}>
        <div className={s.headLeft}>
          <div className={s.titleRow}>
            <h2 className={s.title}>
              {model.totalCount} contribution{model.totalCount === 1 ? '' : 's'} in the last year
            </h2>
            <span className={s.sub}>Threads · Notes · Coworkers · Workspaces</span>
          </div>
        </div>

        <div className={s.stats}>
          <span className={s.stat}>
            <span className={s.statValue}>{model.activeDays}</span> active days
          </span>
          <span className={s.stat}>
            <span className={s.statValue}>{model.currentStreak}d</span> streak
          </span>
          <span className={s.stat}>
            <span className={s.statValue}>{model.longestStreak}d</span> best
          </span>
          <div className={s.paletteToggle} role="group" aria-label="Heatmap palette">
            <button
              type="button"
              className={[s.paletteBtn, palette === 'moss' ? s.paletteBtnOn : ''].join(' ').trim()}
              onClick={() => setPalette('moss')}
            >
              Moss
            </button>
            <button
              type="button"
              className={[s.paletteBtn, palette === 'ember' ? s.paletteBtnOn : ''].join(' ').trim()}
              onClick={() => setPalette('ember')}
            >
              Ember
            </button>
          </div>
        </div>
      </div>

      <div className={s.scroller}>
        <div className={s.calendar}>
          <div className={s.monthRow} aria-hidden>
            {model.monthLabels.map((m) => (
              <span
                key={`${m.label}-${m.weekIndex}`}
                className={s.monthLabel}
                style={{ left: `${(m.weekIndex / model.weeks.length) * 100}%` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className={s.gridRow}>
            <div className={s.weekdays} aria-hidden>
              <span className={s.weekday} />
              <span className={s.weekday}>Mon</span>
              <span className={s.weekday} />
              <span className={s.weekday}>Wed</span>
              <span className={s.weekday} />
              <span className={s.weekday}>Fri</span>
              <span className={s.weekday} />
            </div>

            <div className={s.weeks} role="grid" aria-label="52-week contribution calendar">
              {model.weeks.map((week, wIdx) => (
                <div key={wIdx} className={s.weekCol} role="row">
                  {week.map((day) => {
                    const isSelected = selectedKey === day.dateKey;
                    const label = describeDay(day);
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        role="gridcell"
                        disabled={day.future}
                        aria-label={label}
                        aria-pressed={isSelected}
                        data-date={day.dateKey}
                        data-level={day.level}
                        className={[
                          s.cell,
                          LEVEL_CLASSES[day.level],
                          day.future ? s.cellFuture : '',
                          isSelected ? s.cellSelected : '',
                        ]
                          .join(' ')
                          .trim()}
                        onMouseEnter={() => {
                          if (!day.future) setHovered(day);
                        }}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => {
                          if (!day.future) setHovered(day);
                        }}
                        onBlur={() => setHovered(null)}
                        onClick={() => {
                          if (!day.future) {
                            setSelectedKey((prev) => (prev === day.dateKey ? null : day.dateKey));
                          }
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={s.foot}>
        <span className={s.readout}>
          {activeReadout ? (
            <>
              <span className={s.readoutStrong}>{formatHeatmapDate(activeReadout.dateMs)}</span>
              {' — '}
              {describeDay(activeReadout).replace(` on ${formatHeatmapDate(activeReadout.dateMs)}`, '')}
            </>
          ) : (
            'Hover or click any day to inspect activity breakdown.'
          )}
        </span>

        <span className={s.legend} aria-hidden>
          <span>Less</span>
          <span className={s.legendCell} />
          <span className={[s.legendCell, s.lvl1].join(' ')} />
          <span className={[s.legendCell, s.lvl2].join(' ')} />
          <span className={[s.legendCell, s.lvl3].join(' ')} />
          <span className={[s.legendCell, s.lvl4].join(' ')} />
          <span>More</span>
        </span>
      </div>
    </section>
  );
}
