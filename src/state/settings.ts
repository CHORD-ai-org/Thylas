/**
 * Settings Studio preferences store (`thylas:settings:v1`).
 *
 * Persists interface layout, composer behavior, application toggles,
 * notification preferences, and agent permission defaults locally without
 * breaking the existing `thylas:user:v1` contract.
 */
import { useSyncExternalStore } from 'react';

export type InterfaceLayoutMode = 'knowledge' | 'engineering';
export type QueuedMessageMode = 'queue' | 'immediate';
export type SendMessageKey = 'enter' | 'ctrl-enter';
export type AgentPermissionMode = 'confirm' | 'read-only' | 'workspace';

export type AppSettings = {
  interfaceLayout: InterfaceLayoutMode;
  queuedMessages: QueuedMessageMode;
  sendKey: SendMessageKey;
  preventSleep: boolean;
  keepDockReady: boolean;
  autoCheckUpdates: boolean;
  showHeatmap: boolean;
  notifyNeedsInput: boolean;
  notifyRunComplete: boolean;
  notifyWeeklyDigest: boolean;
  permissionMode: AgentPermissionMode;
  allowConnectorReads: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  interfaceLayout: 'engineering',
  queuedMessages: 'queue',
  sendKey: 'enter',
  preventSleep: false,
  keepDockReady: true,
  autoCheckUpdates: true,
  showHeatmap: true,
  notifyNeedsInput: true,
  notifyRunComplete: true,
  notifyWeeklyDigest: false,
  permissionMode: 'confirm',
  allowConnectorReads: true,
};

const KEY = 'thylas:settings:v1';

function read(): AppSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_SETTINGS };
    const p = parsed as Partial<AppSettings> & { version?: unknown };
    if (p.version !== 1) return { ...DEFAULT_SETTINGS };
    return {
      interfaceLayout:
        p.interfaceLayout === 'knowledge' || p.interfaceLayout === 'engineering'
          ? p.interfaceLayout
          : DEFAULT_SETTINGS.interfaceLayout,
      queuedMessages:
        p.queuedMessages === 'queue' || p.queuedMessages === 'immediate'
          ? p.queuedMessages
          : DEFAULT_SETTINGS.queuedMessages,
      sendKey:
        p.sendKey === 'enter' || p.sendKey === 'ctrl-enter'
          ? p.sendKey
          : DEFAULT_SETTINGS.sendKey,
      preventSleep: typeof p.preventSleep === 'boolean' ? p.preventSleep : DEFAULT_SETTINGS.preventSleep,
      keepDockReady: typeof p.keepDockReady === 'boolean' ? p.keepDockReady : DEFAULT_SETTINGS.keepDockReady,
      autoCheckUpdates:
        typeof p.autoCheckUpdates === 'boolean' ? p.autoCheckUpdates : DEFAULT_SETTINGS.autoCheckUpdates,
      showHeatmap: typeof p.showHeatmap === 'boolean' ? p.showHeatmap : DEFAULT_SETTINGS.showHeatmap,
      notifyNeedsInput:
        typeof p.notifyNeedsInput === 'boolean' ? p.notifyNeedsInput : DEFAULT_SETTINGS.notifyNeedsInput,
      notifyRunComplete:
        typeof p.notifyRunComplete === 'boolean' ? p.notifyRunComplete : DEFAULT_SETTINGS.notifyRunComplete,
      notifyWeeklyDigest:
        typeof p.notifyWeeklyDigest === 'boolean' ? p.notifyWeeklyDigest : DEFAULT_SETTINGS.notifyWeeklyDigest,
      permissionMode:
        p.permissionMode === 'confirm' || p.permissionMode === 'read-only' || p.permissionMode === 'workspace'
          ? p.permissionMode
          : DEFAULT_SETTINGS.permissionMode,
      allowConnectorReads:
        typeof p.allowConnectorReads === 'boolean' ? p.allowConnectorReads : DEFAULT_SETTINGS.allowConnectorReads,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let snapshot: AppSettings = read();
const listeners = new Set<() => void>();

function commit(next: AppSettings): void {
  snapshot = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, ...snapshot }));
    } catch {
      /* quota or private browsing */
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): AppSettings => snapshot;

export function useAppSettings(): AppSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
  commit({ ...snapshot, [key]: value });
}

export function resetAppSettings(): void {
  commit({ ...DEFAULT_SETTINGS });
}
