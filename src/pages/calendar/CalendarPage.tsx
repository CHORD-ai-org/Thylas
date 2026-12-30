import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CALENDAR_SWATCHES,
  SWATCH_BY_ID,
  WEEKDAY_LABELS,
  buildMonthWeeks,
  buildSingleWeek,
  formatTimeZh,
  lunarDayLabel,
  lunarMonthRangeLabel,
  packWeekEvents,
  parseDateKey,
  toDateKey,
  type CalendarColor,
  type CalendarEvent,
  type CalendarMode,
  type CalendarView,
} from '../../lib/calendar';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  toggleCalendarTask,
  updateCalendarEvent,
  useCalendarEvents,
} from '../../state/calendar';
import { pushToast } from '../../state/toast';
import { Button } from '../../components/ui';
import { IconCheck, IconChevron, IconClose, IconPlus, IconSearch } from '../../components/icons';
import s from './calendar.module.css';

const VIEW_LABEL: Record<CalendarView, string> = {
  month: '月',
  week: '周',
  agenda: '日程',
};

const MAX_MONTH_LANES = 4;

type EventDraft = {
  id?: string;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  color: CalendarColor;
  category: string;
  note: string;
  isTask: boolean;
};

function CalendarIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="3" width="12" height="11" rx="2" />
      <path d="M5 1.8v2.4M11 1.8v2.4M2 6.4h12" />
    </svg>
  );
}

function TaskCheckIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.5 8.1 1.7 1.7 3.4-3.6" />
    </svg>
  );
}

export function CalendarPage() {
  const events = useCalendarEvents();
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const initialDate = useMemo(() => parseDateKey(todayKey), [todayKey]);

  const [cursorYear, setCursorYear] = useState(initialDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(initialDate.getMonth());
  const [weekAnchor, setWeekAnchor] = useState(todayKey);
  const [view, setView] = useState<CalendarView>('month');
  const [mode, setMode] = useState<CalendarMode>('calendar');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const [quickTaskTitle, setQuickTaskTitle] = useState('');

  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [overflowDay, setOverflowDay] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        (ev.category ?? '').toLowerCase().includes(q) ||
        (ev.note ?? '').toLowerCase().includes(q),
    );
  }, [events, searchQuery]);

  const monthWeeks = useMemo(
    () => buildMonthWeeks(cursorYear, cursorMonth, todayKey),
    [cursorYear, cursorMonth, todayKey],
  );
  const singleWeek = useMemo(
    () => buildSingleWeek(weekAnchor, todayKey),
    [weekAnchor, todayKey],
  );
  const lunarRange = useMemo(
    () => lunarMonthRangeLabel(cursorYear, cursorMonth),
    [cursorYear, cursorMonth],
  );

  const taskEvents = useMemo(() => {
    const allTasks = filteredEvents
      .filter((ev) => ev.isTask)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    if (taskFilter === 'active') return allTasks.filter((t) => !t.done);
    if (taskFilter === 'done') return allTasks.filter((t) => t.done);
    return allTasks;
  }, [filteredEvents, taskFilter]);

  const agendaGroups = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    const sorted = [...filteredEvents].sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (const ev of sorted) {
      const list = map.get(ev.startDate) ?? [];
      list.push(ev);
      map.set(ev.startDate, list);
    }
    return [...map.entries()];
  }, [filteredEvents]);

  const overflowEvents = useMemo(() => {
    if (!overflowDay) return [];
    return filteredEvents.filter((ev) => ev.startDate <= overflowDay && ev.endDate >= overflowDay);
  }, [filteredEvents, overflowDay]);

  const goToday = () => {
    const dt = parseDateKey(todayKey);
    setCursorYear(dt.getFullYear());
    setCursorMonth(dt.getMonth());
    setWeekAnchor(todayKey);
  };

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === 'week') {
      const dt = parseDateKey(weekAnchor);
      dt.setDate(dt.getDate() + dir * 7);
      const nextKey = toDateKey(dt);
      setWeekAnchor(nextKey);
      setCursorYear(dt.getFullYear());
      setCursorMonth(dt.getMonth());
      return;
    }
    const next = new Date(cursorYear, cursorMonth + dir, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const openCreate = (dateKey: string) => {
    setOverflowDay(null);
    setDraft({
      title: '',
      startDate: dateKey,
      endDate: dateKey,
      startTime: '',
      color: 'sky',
      category: 'Product',
      note: '',
      isTask: mode === 'tasks',
    });
  };

  const openEdit = (ev: CalendarEvent) => {
    setOverflowDay(null);
    setDraft({
      id: ev.id,
      title: ev.title,
      startDate: ev.startDate,
      endDate: ev.endDate,
      startTime: ev.startTime ?? '',
      color: ev.color,
      category: ev.category ?? '',
      note: ev.note ?? '',
      isTask: Boolean(ev.isTask),
    });
  };

  const saveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (draft.id) {
      updateCalendarEvent(draft.id, {
        title: draft.title.trim() || 'Untitled event',
        startDate: draft.startDate,
        endDate: draft.endDate >= draft.startDate ? draft.endDate : draft.startDate,
        ...(draft.startTime ? { startTime: draft.startTime } : { startTime: undefined }),
        color: draft.color,
        ...(draft.category ? { category: draft.category } : { category: undefined }),
        ...(draft.note ? { note: draft.note } : { note: undefined }),
        isTask: draft.isTask,
      });
      pushToast({ message: `Updated “${draft.title.trim() || 'event'}”`, tone: 'ok' });
    } else {
      const created = createCalendarEvent({
        title: draft.title,
        startDate: draft.startDate,
        endDate: draft.endDate,
        ...(draft.startTime ? { startTime: draft.startTime } : {}),
        color: draft.color,
        ...(draft.category ? { category: draft.category } : {}),
        ...(draft.note ? { note: draft.note } : {}),
        isTask: draft.isTask,
      });
      pushToast({ message: `Added “${created.title}”`, tone: 'ok' });
    }
    setDraft(null);
  };

  const addQuickTask = (e: React.FormEvent) => {
    e.preventDefault();
    const t = quickTaskTitle.trim();
    if (!t) return;
    createCalendarEvent({
      title: t,
      startDate: todayKey,
      color: 'sky',
      category: 'Product',
      isTask: true,
    });
    setQuickTaskTitle('');
    pushToast({ message: `Added task “${t}”`, tone: 'ok' });
  };

  return (
    <div className={s.page} data-calendar-page>
      {/* Google Calendar–inspired top bar */}
      <header className={s.toolbar}>
        <div className={s.toolLeft}>
          <button type="button" className={s.todayBtn} onClick={goToday} data-cal-today>
            今天
          </button>

          <div className={s.navArrows}>
            <button
              type="button"
              className={s.arrowBtn}
              aria-label="Previous period"
              onClick={() => shiftPeriod(-1)}
              data-cal-prev
            >
              <IconChevron size={14} dir="left" />
            </button>
            <button
              type="button"
              className={s.arrowBtn}
              aria-label="Next period"
              onClick={() => shiftPeriod(1)}
              data-cal-next
            >
              <IconChevron size={14} dir="right" />
            </button>
          </div>

          <div className={s.titleBlock}>
            <h1 className={s.monthTitle} data-cal-title>
              {cursorYear}年{cursorMonth + 1}月
            </h1>
            {lunarRange ? <span className={s.lunarSub}>{lunarRange}</span> : null}
          </div>
        </div>

        <div className={s.toolRight}>
          {searchOpen ? (
            <div className={s.searchWrap}>
              <IconSearch size={13} />
              <input
                type="text"
                className={s.searchInput}
                placeholder="搜索日程…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                data-cal-search
              />
              <button
                type="button"
                className={s.arrowBtn}
                style={{ width: 20, height: 20 }}
                aria-label="Close search"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
              >
                <IconClose size={11} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={s.iconCircleBtn}
              aria-label="Search events"
              title="搜索日程"
              onClick={() => setSearchOpen(true)}
            >
              <IconSearch size={15} />
            </button>
          )}

          {/* View dropdown (月 / 周 / 日程) */}
          {mode === 'calendar' ? (
            <div className={s.viewDropWrap}>
              <button
                type="button"
                className={s.viewDropBtn}
                aria-haspopup="listbox"
                aria-expanded={viewMenuOpen}
                onClick={() => setViewMenuOpen((v) => !v)}
                data-cal-view-trigger
              >
                <span>{VIEW_LABEL[view]}</span>
                <IconChevron size={11} dir="down" />
              </button>
              {viewMenuOpen ? (
                <>
                  <div className={s.dropScrim} aria-hidden onClick={() => setViewMenuOpen(false)} />
                  <div className={s.dropMenu} role="listbox">
                    {(['month', 'week', 'agenda'] as CalendarView[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="option"
                        aria-selected={view === v}
                        className={[s.dropItem, view === v ? s.dropItemOn : ''].join(' ').trim()}
                        data-cal-view-option={v}
                        onClick={() => {
                          setView(v);
                          setViewMenuOpen(false);
                        }}
                      >
                        <span>{VIEW_LABEL[v]}</span>
                        {view === v ? <IconCheck size={12} /> : null}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          {/* Reference segmented pill switch: Calendar | Tasks */}
          <div className={s.modePill} role="tablist" aria-label="Calendar or Tasks">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'calendar'}
              aria-label="Calendar view"
              title="日历"
              className={[s.modeBtn, mode === 'calendar' ? s.modeBtnOn : ''].join(' ').trim()}
              onClick={() => setMode('calendar')}
              data-cal-mode="calendar"
            >
              <CalendarIcon size={15} />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'tasks'}
              aria-label="Tasks view"
              title="待办任务"
              className={[s.modeBtn, mode === 'tasks' ? s.modeBtnOn : ''].join(' ').trim()}
              onClick={() => setMode('tasks')}
              data-cal-mode="tasks"
            >
              <TaskCheckIcon size={15} />
            </button>
          </div>

          <Button
            size="sm"
            variant="primary"
            icon={<IconPlus size={13} />}
            onClick={() => openCreate(todayKey)}
            data-cal-new
          >
            新建
          </Button>
        </div>
      </header>

      {/* ================= TASKS MODE ================= */}
      {mode === 'tasks' ? (
        <div className={s.listStage} data-cal-tasks-view>
          <div className={s.listInner}>
            <form className={s.taskAddBar} onSubmit={addQuickTask}>
              <input
                type="text"
                className={s.taskAddInput}
                placeholder="添加今日待办任务，按回车保存…"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
              />
              <Button size="sm" variant="primary" type="submit" disabled={!quickTaskTitle.trim()}>
                添加
              </Button>
            </form>

            <div className={s.filterPills}>
              {(['all', 'active', 'done'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={[s.filterPill, taskFilter === f ? s.filterPillOn : ''].join(' ').trim()}
                  onClick={() => setTaskFilter(f)}
                >
                  {f === 'all' ? '全部' : f === 'active' ? '未完成' : '已完成'}
                </button>
              ))}
            </div>

            <div className={s.agendaGroup}>
              {taskEvents.length === 0 ? (
                <p className={s.lunarSub}>暂无匹配任务。</p>
              ) : (
                taskEvents.map((task) => {
                  const swatch = SWATCH_BY_ID[task.color];
                  return (
                    <div key={task.id} className={s.agendaRow}>
                      <button
                        type="button"
                        className={[s.taskCheck, task.done ? s.taskCheckDone : ''].join(' ').trim()}
                        aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                        onClick={() => toggleCalendarTask(task.id)}
                      >
                        {task.done ? '✓' : ''}
                      </button>
                      <button
                        type="button"
                        className={s.agendaMain}
                        style={{ textAlign: 'left', cursor: 'pointer' }}
                        onClick={() => openEdit(task)}
                      >
                        <span
                          className={[s.agendaTitle, task.done ? s.eventBarDone : ''].join(' ').trim()}
                        >
                          {task.title}
                        </span>
                        <span className={s.agendaMeta}>
                          {task.startDate} ({lunarDayLabel(task.startDate)})
                          {task.category ? ` · ${task.category}` : ''}
                        </span>
                      </button>
                      <span className={s.colorDot} style={{ background: swatch.bg }} />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : view === 'month' ? (
        /* ================= MONTH GRID VIEW (Signature!) ================= */
        <>
          <div className={s.weekdayRow} aria-hidden>
            {WEEKDAY_LABELS.map((label) => (
              <div key={label} className={s.weekdayCell}>
                {label}
              </div>
            ))}
          </div>

          <div className={s.monthGrid} data-cal-month-grid>
            {monthWeeks.map((week, wIdx) => {
              const packed = packWeekEvents(week, filteredEvents, MAX_MONTH_LANES);
              const hasOverflow = packed.overflowByCol.some((n) => n > 0);
              return (
                <div key={week[0]?.dateKey ?? wIdx} className={s.weekRow}>
                  {/* Layer 1: clickable day background cells */}
                  <div className={s.weekBg}>
                    {week.map((day) => (
                      <div
                        key={day.dateKey}
                        className={[s.dayBgCell, !day.inCurrentMonth ? s.dayBgMuted : '']
                          .join(' ')
                          .trim()}
                        onClick={() => openCreate(day.dateKey)}
                        data-cal-day={day.dateKey}
                      />
                    ))}
                  </div>

                  {/* Layer 2: Date + Lunar headers */}
                  <div className={s.weekDateRow}>
                    {week.map((day) => {
                      const showMonthPrefix = day.day === 1 || (wIdx === 0 && day.dateKey === week[0]?.dateKey);
                      return (
                        <div
                          key={day.dateKey}
                          className={[s.dayDateCell, !day.inCurrentMonth ? s.dayDateMuted : '']
                            .join(' ')
                            .trim()}
                        >
                          <span
                            className={[s.dayNumPill, day.isToday ? s.dayNumToday : '']
                              .join(' ')
                              .trim()}
                          >
                            {showMonthPrefix ? `${day.monthIndex + 1}月 ${day.day}日` : day.day}
                          </span>
                          {day.lunar ? <span className={s.dayLunar}>({day.lunar})</span> : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Layer 3: Spanning multi-day event pill bars */}
                  <div className={s.weekBarsGrid}>
                    {packed.visibleBars.map((bar) => {
                      const swatch = SWATCH_BY_ID[bar.event.color];
                      return (
                        <button
                          key={`${bar.event.id}-${wIdx}`}
                          type="button"
                          className={[
                            s.eventBar,
                            bar.continuesLeft ? s.eventBarContLeft : '',
                            bar.continuesRight ? s.eventBarContRight : '',
                            bar.event.done ? s.eventBarDone : '',
                          ]
                            .join(' ')
                            .trim()}
                          style={{
                            gridColumn: `${bar.startCol + 1} / span ${bar.span}`,
                            gridRow: bar.lane + 1,
                            background: swatch.bg,
                            color: swatch.fg,
                          }}
                          title={`${bar.event.title} (${bar.event.startDate}${bar.event.endDate !== bar.event.startDate ? ` ~ ${bar.event.endDate}` : ''})`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(bar.event);
                          }}
                          data-cal-event={bar.event.id}
                        >
                          {bar.event.startTime && !bar.continuesLeft ? (
                            <span className={s.eventBarTime}>{formatTimeZh(bar.event.startTime)}</span>
                          ) : null}
                          <span className={s.eventBarTitle}>
                            {bar.event.isTask && bar.event.done ? '✓ ' : ''}
                            {bar.event.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Layer 4: Overflow "另外 N 项" buttons */}
                  {hasOverflow ? (
                    <div className={s.overflowRow}>
                      {packed.overflowByCol.map((count, cIdx) => {
                        const day = week[cIdx];
                        return (
                          <div key={day?.dateKey ?? cIdx}>
                            {count > 0 && day ? (
                              <button
                                type="button"
                                className={s.overflowBtn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOverflowDay(day.dateKey);
                                }}
                                data-cal-overflow={day.dateKey}
                              >
                                另外 {count} 项
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      ) : view === 'week' ? (
        /* ================= WEEK VIEW ================= */
        <div className={s.weekViewWrap} data-cal-week-view>
          <div className={s.weekViewCols}>
            {singleWeek.map((day, i) => {
              const dayItems = filteredEvents.filter(
                (ev) => ev.startDate <= day.dateKey && ev.endDate >= day.dateKey,
              );
              return (
                <div
                  key={day.dateKey}
                  className={s.weekCol}
                  onClick={() => openCreate(day.dateKey)}
                >
                  <div className={s.weekColHead}>
                    <span className={s.lunarSub}>{WEEKDAY_LABELS[i]}</span>
                    <span
                      className={[s.weekColNum, day.isToday ? s.weekColNumToday : '']
                        .join(' ')
                        .trim()}
                    >
                      {day.day}
                    </span>
                    <span className={s.lunarSub}>{day.lunar}</span>
                  </div>
                  {dayItems.map((ev) => {
                    const swatch = SWATCH_BY_ID[ev.color];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={[s.weekCard, ev.done ? s.eventBarDone : ''].join(' ').trim()}
                        style={{ background: swatch.bg, color: swatch.fg }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(ev);
                        }}
                      >
                        <span className={s.weekCardTitle}>{ev.title}</span>
                        <span className={s.weekCardMeta}>
                          {ev.startTime ? formatTimeZh(ev.startTime) : ev.endDate !== ev.startDate ? `${ev.startDate.slice(5)}–${ev.endDate.slice(5)}` : '全天'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ================= AGENDA VIEW ================= */
        <div className={s.listStage} data-cal-agenda-view>
          <div className={s.listInner}>
            {agendaGroups.map(([dateKey, items]) => (
              <section key={dateKey} className={s.agendaGroup}>
                <div className={s.agendaDateHead}>
                  <span className={s.agendaDateTitle}>{dateKey}</span>
                  <span className={s.lunarSub}>{lunarDayLabel(dateKey)}</span>
                </div>
                {items.map((ev) => {
                  const swatch = SWATCH_BY_ID[ev.color];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      className={s.agendaRow}
                      onClick={() => openEdit(ev)}
                    >
                      <span className={s.colorDot} style={{ background: swatch.bg }} />
                      <div className={s.agendaMain}>
                        <span className={[s.agendaTitle, ev.done ? s.eventBarDone : ''].join(' ').trim()}>
                          {ev.title}
                        </span>
                        <span className={s.agendaMeta}>
                          {ev.endDate !== ev.startDate ? `${ev.startDate} ~ ${ev.endDate}` : ev.startTime ? formatTimeZh(ev.startTime) : '全天'}
                          {ev.category ? ` · ${ev.category}` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
        </div>
      )}

      {/* Day Overflow Modal ("另外 N 项") */}
      {overflowDay
        ? createPortal(
            <div
              className={s.modalBackdrop}
              role="presentation"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setOverflowDay(null);
              }}
            >
              <div className={s.modalCard} role="dialog" aria-label={`Events on ${overflowDay}`}>
                <div className={s.modalHead}>
                  <h2 className={s.modalTitle}>
                    {overflowDay} · {lunarDayLabel(overflowDay)}
                  </h2>
                  <button type="button" className={s.arrowBtn} onClick={() => setOverflowDay(null)}>
                    <IconClose size={14} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {overflowEvents.map((ev) => {
                    const swatch = SWATCH_BY_ID[ev.color];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={s.eventBar}
                        style={{ background: swatch.bg, color: swatch.fg, height: 28, margin: 0 }}
                        onClick={() => openEdit(ev)}
                      >
                        <span className={s.eventBarTitle}>{ev.title}</span>
                      </button>
                    );
                  })}
                </div>
                <div className={s.modalFoot}>
                  <Button size="sm" variant="primary" onClick={() => openCreate(overflowDay)}>
                    + 在此日新建
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setOverflowDay(null)}>
                    关闭
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Create / Edit Event Modal */}
      {draft
        ? createPortal(
            <div
              className={s.modalBackdrop}
              role="presentation"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setDraft(null);
              }}
            >
              <form className={s.modalCard} onSubmit={saveDraft} role="dialog" aria-label="Event editor">
                <div className={s.modalHead}>
                  <h2 className={s.modalTitle}>{draft.id ? '编辑日程' : '新建日程'}</h2>
                  <button type="button" className={s.arrowBtn} onClick={() => setDraft(null)}>
                    <IconClose size={14} />
                  </button>
                </div>

                <div className={s.field}>
                  <label className={s.fieldLabel}>标题</label>
                  <input
                    type="text"
                    className={s.input}
                    placeholder="例如：Paper Ablation 实验周"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    autoFocus
                    data-cal-input-title
                  />
                </div>

                <div className={s.fieldRow}>
                  <div className={s.field}>
                    <label className={s.fieldLabel}>开始日期</label>
                    <input
                      type="date"
                      className={s.input}
                      value={draft.startDate}
                      onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                    />
                  </div>
                  <div className={s.field}>
                    <label className={s.fieldLabel}>结束日期</label>
                    <input
                      type="date"
                      className={s.input}
                      value={draft.endDate}
                      onChange={(e) => setDraft({ ...draft, endDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className={s.fieldRow}>
                  <div className={s.field}>
                    <label className={s.fieldLabel}>时间（可选）</label>
                    <input
                      type="time"
                      className={s.input}
                      value={draft.startTime}
                      onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                    />
                  </div>
                  <div className={s.field}>
                    <label className={s.fieldLabel}>分类</label>
                    <input
                      type="text"
                      className={s.input}
                      placeholder="Product / Research / Life"
                      value={draft.category}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    />
                  </div>
                </div>

                <div className={s.field}>
                  <label className={s.fieldLabel}>颜色</label>
                  <div className={s.swatchRow}>
                    {CALENDAR_SWATCHES.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        className={[s.swatchBtn, draft.color === sw.id ? s.swatchBtnOn : '']
                          .join(' ')
                          .trim()}
                        style={{ background: sw.bg }}
                        aria-label={sw.label}
                        onClick={() => setDraft({ ...draft, color: sw.id })}
                      >
                        {draft.color === sw.id ? '✓' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <label className={s.checkRow}>
                  <input
                    type="checkbox"
                    checked={draft.isTask}
                    onChange={(e) => setDraft({ ...draft, isTask: e.target.checked })}
                  />
                  <span>同步到待办任务视图</span>
                </label>

                <div className={s.field}>
                  <label className={s.fieldLabel}>备注</label>
                  <textarea
                    className={s.textarea}
                    placeholder="补充地点、链接或说明…"
                    value={draft.note}
                    onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  />
                </div>

                <div className={s.modalFoot}>
                  {draft.id ? (
                    <button
                      type="button"
                      className={s.dangerBtn}
                      onClick={() => {
                        deleteCalendarEvent(draft.id!);
                        setDraft(null);
                        pushToast({ message: '已删除日程', tone: 'plain' });
                      }}
                    >
                      删除
                    </button>
                  ) : (
                    <span />
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                      取消
                    </Button>
                    <Button size="sm" variant="primary" type="submit" data-cal-save>
                      保存
                    </Button>
                  </div>
                </div>
              </form>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
