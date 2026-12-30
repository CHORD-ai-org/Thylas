import { useSyncExternalStore } from 'react';
import { CALENDAR_SEEDS } from '../data/calendarSeeds';
import type { CalendarColor, CalendarEvent } from '../lib/calendar';

const KEY = 'thylas:calendar:v1';

const hasStorage = () => typeof localStorage !== 'undefined';

function read(): CalendarEvent[] {
  if (!hasStorage()) return [...CALENDAR_SEEDS];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [...CALENDAR_SEEDS];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...CALENDAR_SEEDS];
    return parsed as CalendarEvent[];
  } catch {
    return [...CALENDAR_SEEDS];
  }
}

let snapshot: CalendarEvent[] | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): CalendarEvent[] {
  snapshot ??= read();
  return snapshot;
}

function commit(next: CalendarEvent[]): void {
  snapshot = next;
  if (hasStorage()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useCalendarEvents(): CalendarEvent[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function createCalendarEvent(input: {
  title: string;
  startDate: string;
  endDate?: string;
  startTime?: string;
  color: CalendarColor;
  note?: string;
  category?: string;
  isTask?: boolean;
}): CalendarEvent {
  const start = input.startDate;
  const end = input.endDate && input.endDate >= start ? input.endDate : start;
  const ev: CalendarEvent = {
    id: `cal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim() || 'Untitled event',
    startDate: start,
    endDate: end,
    ...(input.startTime ? { startTime: input.startTime } : {}),
    color: input.color,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    ...(input.category?.trim() ? { category: input.category.trim() } : {}),
    ...(input.isTask ? { isTask: true, done: false } : {}),
  };
  commit([...getSnapshot(), ev]);
  return ev;
}

export function updateCalendarEvent(
  id: string,
  patch: Partial<Omit<CalendarEvent, 'id'>>,
): void {
  const next = getSnapshot().map((ev) => {
    if (ev.id !== id) return ev;
    const merged = { ...ev, ...patch };
    if (merged.endDate < merged.startDate) merged.endDate = merged.startDate;
    return merged;
  });
  commit(next);
}

export function toggleCalendarTask(id: string): void {
  commit(
    getSnapshot().map((ev) => (ev.id === id ? { ...ev, done: !ev.done } : ev)),
  );
}

export function deleteCalendarEvent(id: string): void {
  commit(getSnapshot().filter((ev) => ev.id !== id));
}

export function resetCalendarEvents(): void {
  commit([...CALENDAR_SEEDS]);
}
