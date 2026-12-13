import { BOARDS, FILES, FOLDERS, PROCESSES, RECENT } from './mock';
import type { Board, FileItem, FileKind, Folder, Process, RunState, Workspace } from './types';
import type { Tone } from '../lib/tone';
import { routes } from '../lib/routes';
import { listNotes } from '../state/notes';
import { liveIds, listWorkspaces } from '../state/workspaces';

/* Every read below crosses the same gate. A workspace can be deleted at
   runtime, and its files, boards, runs and folders are still in the sample
   data; without this filter a deleted workspace's objects would keep appearing
   in Recently, in the palette, and behind an open tab. */
const alive = (wsId: string | undefined): boolean =>
  wsId !== undefined && liveIds().has(wsId);

export const workspaces = (): Workspace[] => listWorkspaces();

export function getWorkspace(id: string | undefined): Workspace | undefined {
  return listWorkspaces().find((w) => w.id === id);
}

export function foldersIn(wsId: string): Folder[] {
  return alive(wsId) ? FOLDERS.filter((f) => f.wsId === wsId) : [];
}

export function filesIn(wsId: string): FileItem[] {
  return alive(wsId) ? FILES.filter((f) => f.wsId === wsId) : [];
}

export function filesInFolder(wsId: string, folderId: string | null): FileItem[] {
  return alive(wsId) ? FILES.filter((f) => f.wsId === wsId && f.folderId === folderId) : [];
}

export function getFile(id: string | undefined): FileItem | undefined {
  const file = FILES.find((f) => f.id === id);
  return file && alive(file.wsId) ? file : undefined;
}

export function boardsIn(wsId: string): Board[] {
  return alive(wsId) ? BOARDS.filter((b) => b.wsId === wsId) : [];
}

export function getBoard(id: string | undefined): Board | undefined {
  const board = BOARDS.find((b) => b.id === id);
  return board && alive(board.wsId) ? board : undefined;
}

export function processesIn(wsId: string): Process[] {
  return alive(wsId) ? PROCESSES.filter((p) => p.wsId === wsId) : [];
}

/** Runs waiting on a person, across every workspace. Overview owns the only
    cross-workspace list in the app; keeping the filter here means the lede and
    the "Needs you" rows can never disagree about what counts. */
export function needsInput(): Process[] {
  return PROCESSES.filter((p) => p.state === 'needs_input' && alive(p.wsId));
}

/** The live run worth showing at the top of Overview: the first one actually
    working, across every workspace. Null is a real answer — the hero then shows
    the last completed run instead of inventing activity. */
export function runningNow(): Process | null {
  return PROCESSES.find((p) => p.state === 'running' && alive(p.wsId)) ?? null;
}

export function getProcess(id: string | undefined): Process | undefined {
  const run = PROCESSES.find((p) => p.id === id);
  return run && alive(run.wsId) ? run : undefined;
}

export function recent(): typeof RECENT {
  return RECENT.filter((item) => alive(item.wsId));
}

export const STATE_LABEL: Record<RunState, string> = {
  queued: 'queued',
  running: 'running',
  needs_input: 'needs you',
  succeeded: 'done',
  failed: 'failed',
  stopped: 'stopped',
};

export const STATE_TONE: Record<RunState, Tone> = {
  queued: 'idle',
  running: 'live',
  needs_input: 'warn',
  succeeded: 'ok',
  failed: 'error',
  stopped: 'idle',
};

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The Overview lede. Kept next to `needsInput()` so the zero state cannot be
    a sentence that only exists in a screenshot: it is a tested pure function. */
export function pendingLede(count: number): string {
  const tail = 'Pick up the thread you dropped, or describe something new.';
  if (count === 0) return `Nothing needs you right now. ${tail}`;
  return `${plural(count, 'process', 'processes')} ${count === 1 ? 'needs' : 'need'} a decision. ${tail}`;
}



/* ---------------- workspace home ----------------
 *
 * The home reads one workspace and nothing else. Every function below takes a
 * `wsId` and returns only that workspace's objects; a function that could
 * return another workspace's row does not belong in this block.
 *
 * On time: files and boards carry a human age ("2h ago", "yesterday"), notes
 * carry an epoch, and runs carry an age. There is no timestamp to sort by, so
 * `ageMinutes` reads the vocabulary the data actually uses and returns minutes.
 * Anything it cannot parse sorts last instead of pretending to be recent. When
 * the backend starts returning real timestamps, this function is the one place
 * to replace — the ledger then shows clock times instead of ages.
 */

export type DeskItem = {
  kind: 'file' | 'board' | 'note';
  id: string;
  label: string;
  when: string;
  minutes: number;
  /** Only for files: which material to draw as the cover. */
  fileKind?: FileKind;
};

export type WorkspaceEvent = {
  key: string;
  kind: 'file' | 'board' | 'note' | 'run';
  label: string;
  when: string;
  minutes: number;
  route: string;
};

/** Minutes since an "age" string, or Infinity for a shape we do not know. */
export function ageMinutes(text: string | undefined | null): number {
  if (!text) return Number.POSITIVE_INFINITY;
  const t = text.trim().toLowerCase();
  if (t === 'now' || t === 'just now') return 0;
  if (t === 'yesterday') return 24 * 60;
  if (t === 'last week') return 7 * 24 * 60;
  const m = /^(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b/.exec(t);
  if (!m) return Number.POSITIVE_INFINITY;
  const n = Number(m[1]);
  const unit = m[2] ?? 'm';
  if (unit.startsWith('m')) return n;
  if (unit.startsWith('h')) return n * 60;
  return n * 24 * 60;
}

/** Minutes back into the same vocabulary the seed data uses. */
function agoText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d}d ago`;
  return 'last week';
}

function noteItems(wsId: string): DeskItem[] {
  return listNotes()
    .filter((note) => note.scope === 'workspace' && note.wsId === wsId)
    .map((note) => {
      const minutes = Math.max(0, (Date.now() - note.updatedAt) / 60_000);
      return {
        kind: 'note' as const,
        id: note.id,
        label: note.title,
        when: agoText(minutes),
        minutes,
      };
    });
}

/** The workspace's material, newest first, across kinds. Mixed kinds are the
    point: a place is boards *and* files *and* notes. */
export function deskItems(wsId: string, limit = 6): DeskItem[] {
  if (!alive(wsId)) return [];
  const files: DeskItem[] = FILES.filter((f) => f.wsId === wsId).map((f) => ({
    kind: 'file',
    id: f.id,
    label: f.name,
    when: f.updated,
    minutes: ageMinutes(f.updated),
    fileKind: f.kind,
  }));
  const boards: DeskItem[] = BOARDS.filter((b) => b.wsId === wsId).map((b) => ({
    kind: 'board',
    id: b.id,
    label: b.name,
    when: b.updated,
    minutes: ageMinutes(b.updated),
  }));
  return [...files, ...boards, ...noteItems(wsId)]
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, limit);
}

/** What changed in this workspace, newest first. Runs are included because a
    run is the loudest thing that can happen to a place. */
export function workspaceEvents(wsId: string, limit = 8): WorkspaceEvent[] {
  if (!alive(wsId)) return [];
  const events: WorkspaceEvent[] = [
    ...deskItems(wsId, Number.POSITIVE_INFINITY).map((item) => ({
      key: `${item.kind}-${item.id}`,
      kind: item.kind,
      label: item.label,
      when: item.when,
      minutes: item.minutes,
      route:
        item.kind === 'file'
          ? routes.file(wsId, item.id)
          : item.kind === 'board'
            ? routes.board(wsId, item.id)
            : routes.note(item.id),
    })),
    ...PROCESSES.filter((p) => p.wsId === wsId).map((p) => ({
      key: `run-${p.id}`,
      kind: 'run' as const,
      label: p.name,
      when: p.started,
      minutes: ageMinutes(p.started),
      route: routes.run(wsId, p.id),
    })),
  ];
  return events.sort((a, b) => a.minutes - b.minutes).slice(0, limit);
}

/** The newest activity in the workspace, for the header line. Null when the
    place has never been touched — which is a fact, not an error. */
export function lastTouched(wsId: string): string | null {
  const [first] = workspaceEvents(wsId, 1);
  return first?.when ?? null;
}

export type PrimaryRun = {
  run: Process;
  why: 'running' | 'needs_input' | 'finished';
};

/** The run this workspace should show: live first, then one waiting on a
    person, then the most recent finished one. */
export function primaryRun(wsId: string): PrimaryRun | null {
  if (!alive(wsId)) return null;
  const runs = PROCESSES.filter((p) => p.wsId === wsId);
  const byAge = [...runs].sort((a, b) => ageMinutes(a.started) - ageMinutes(b.started));
  const running = byAge.find((p) => p.state === 'running');
  if (running) return { run: running, why: 'running' };
  const waiting = byAge.find((p) => p.state === 'needs_input');
  if (waiting) return { run: waiting, why: 'needs_input' };
  const finished = byAge.find((p) => p.state === 'succeeded' || p.state === 'failed');
  return finished ? { run: finished, why: 'finished' } : null;
}

/** Runs in this workspace that are waiting on a person. */
export function waitingHere(wsId: string): Process[] {
  return alive(wsId) ? PROCESSES.filter((p) => p.wsId === wsId && p.state === 'needs_input') : [];
}
