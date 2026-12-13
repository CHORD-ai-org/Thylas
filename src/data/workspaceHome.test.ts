import { describe, expect, it } from 'vitest';
import { ageMinutes, deskItems, lastTouched, primaryRun, waitingHere, workspaceEvents } from './selectors';
import { workspaceRoom, switchWorkspace } from '../lib/routes';

/* The workspace home reads one workspace and never another. These tests pin the
   two things that are easy to get wrong and expensive to notice: the age
   vocabulary the seed data actually uses, and scope. */

describe('ageMinutes', () => {
  it('reads the vocabulary the data uses', () => {
    expect(ageMinutes('12m ago')).toBe(12);
    expect(ageMinutes('3h ago')).toBe(180);
    expect(ageMinutes('3d ago')).toBe(4320);
    expect(ageMinutes('yesterday')).toBe(1440);
    expect(ageMinutes('last week')).toBe(10080);
    expect(ageMinutes('just now')).toBe(0);
  });

  it('reads the long forms a backend would send', () => {
    expect(ageMinutes('2 hours ago')).toBe(120);
    expect(ageMinutes('1 day ago')).toBe(1440);
  });

  it('never guesses: unknown shapes sort last', () => {
    expect(ageMinutes(undefined)).toBe(Number.POSITIVE_INFINITY);
    expect(ageMinutes('')).toBe(Number.POSITIVE_INFINITY);
    expect(ageMinutes('sometime')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('deskItems', () => {
  it('is scoped to one workspace', () => {
    const items = deskItems('ws-research', 50);
    expect(items.length).toBeGreaterThan(5);
    expect(items.every((item) => item.kind !== 'note' || item.id.startsWith('n-'))).toBe(true);
    const onda = deskItems('ws-onda', 50);
    expect(onda.some((item) => item.label === 'raw-runs.parquet')).toBe(false);
  });

  it('mixes kinds instead of showing one material type', () => {
    const kinds = new Set(deskItems('ws-research', 50).map((item) => item.kind));
    expect(kinds.has('file')).toBe(true);
    expect(kinds.has('board')).toBe(true);
  });

  it('sorts newest first and honours the limit', () => {
    const items = deskItems('ws-research', 6);
    expect(items).toHaveLength(6);
    const minutes = items.map((item) => item.minutes);
    expect([...minutes].sort((a, b) => a - b)).toEqual(minutes);
  });
});

describe('workspaceEvents', () => {
  it('never leaks another workspace', () => {
    const ondaIds = new Set(deskItems('ws-onda', 50).map((item) => item.id));
    const leaked = workspaceEvents('ws-research', 50).filter(
      (event) => ondaIds.has(event.key.split('-').slice(1).join('-')),
    );
    expect(leaked).toHaveLength(0);
  });

  it('includes runs, which are the loudest thing a place does', () => {
    const kinds = new Set(workspaceEvents('ws-research').map((event) => event.kind));
    expect(kinds.has('run')).toBe(true);
  });

  it('caps at eight rows by default', () => {
    expect(workspaceEvents('ws-research')).toHaveLength(8);
  });
});

describe('lastTouched', () => {
  it('is the newest event, or null for a place nobody touched', () => {
    expect(lastTouched('ws-research')).toBeTruthy();
    expect(lastTouched('ws-does-not-exist')).toBeNull();
  });
});

describe('primaryRun', () => {
  it('prefers a running run, then one waiting on a person', () => {
    const primary = primaryRun('ws-research');
    expect(primary?.why).toBe('running');
    expect(primary?.run.id).toBe('run-baseline');
  });

  it('returns null when the workspace has no runs', () => {
    expect(primaryRun('ws-does-not-exist')).toBeNull();
  });

  it('waitingHere lists only needs_input runs in that workspace', () => {
    const waiting = waitingHere('ws-research');
    expect(waiting.every((run) => run.state === 'needs_input' && run.wsId === 'ws-research')).toBe(true);
  });
});

describe('workspaceRoom', () => {
  it('treats the room root as the home', () => {
    expect(workspaceRoom('/w/ws-research')).toBe('home');
    expect(workspaceRoom('/w/ws-research/')).toBe('home');
    expect(workspaceRoom('/w/ws-research/files')).toBe('files');
    expect(workspaceRoom('/overview')).toBeNull();
  });

  it('keeps the room when switching, from outside lands on home', () => {
    expect(switchWorkspace('/w/ws-research/files', 'ws-onda')).toBe('/w/ws-onda/files');
    expect(switchWorkspace('/w/ws-research', 'ws-onda')).toBe('/w/ws-onda');
    expect(switchWorkspace('/overview', 'ws-onda')).toBe('/w/ws-onda');
    expect(switchWorkspace('/notes', 'ws-onda')).toBe('/w/ws-onda');
  });
});
