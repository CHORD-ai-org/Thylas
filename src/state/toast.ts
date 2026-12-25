import { useSyncExternalStore } from 'react';
import type { Tone } from '../lib/tone';

export type ToastAction = {
  label: string;
  onClick: () => void;
};

export type ToastItem = {
  id: string;
  message: string;
  detail?: string;
  tone?: Tone | 'plain';
  action?: ToastAction;
  createdAt: number;
  durationMs: number;
};

export type PushToastInput = {
  message: string;
  detail?: string;
  tone?: Tone | 'plain';
  action?: ToastAction;
  durationMs?: number;
};

const MAX_TOASTS = 3;
const DEFAULT_DURATION_MS = 3600;

let seq = 0;
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

function clearTimer(id: string): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

function scheduleDismiss(item: ToastItem): void {
  if (item.durationMs <= 0) return;
  clearTimer(item.id);
  timers.set(
    item.id,
    setTimeout(() => {
      dismissToast(item.id);
    }, item.durationMs),
  );
}

export function pushToast(input: PushToastInput): string {
  seq += 1;
  const id = `toast-${seq}`;
  const item: ToastItem = {
    id,
    message: input.message,
    ...(input.detail ? { detail: input.detail } : {}),
    tone: input.tone ?? 'plain',
    ...(input.action ? { action: input.action } : {}),
    createdAt: Date.now(),
    durationMs: input.durationMs ?? DEFAULT_DURATION_MS,
  };
  const next = [...toasts, item];
  while (next.length > MAX_TOASTS) {
    const dropped = next.shift();
    if (dropped) clearTimer(dropped.id);
  }
  toasts = next;
  scheduleDismiss(item);
  emit();
  return id;
}

export function dismissToast(id: string): void {
  clearTimer(id);
  const next = toasts.filter((t) => t.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

export function pauseToast(id: string): void {
  clearTimer(id);
}

export function resumeToast(id: string): void {
  const item = toasts.find((t) => t.id === id);
  if (!item) return;
  scheduleDismiss({ ...item, durationMs: Math.min(item.durationMs, 2200) });
}

export function clearToasts(): void {
  for (const id of timers.keys()) clearTimer(id);
  if (toasts.length === 0) return;
  toasts = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): ToastItem[] {
  return toasts;
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
