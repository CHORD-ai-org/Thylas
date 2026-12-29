import { describe, expect, it } from 'vitest';
import {
  buildNoteGraph,
  computeNoteStats,
  diffLines,
  extractOutline,
  findDanglingTargets,
  findUnlinkedMentions,
  linkFirstMention,
  type WorkbenchNoteLike,
} from './notes-workbench';

const NOTES: WorkbenchNoteLike[] = [
  {
    id: 'n-1',
    title: 'Method Note',
    scope: 'workspace',
    wsId: 'ws-r',
    body: '## Overview\nWe compare against Baseline Run and [[Missing Paper]].\n\n## Results\n- Item one\n- Item two\n\n```\nconsole.log("[[Ignore Me]]")\n```',
    version: 2,
    updatedAt: 1000,
  },
  {
    id: 'n-2',
    title: 'Baseline Run',
    scope: 'workspace',
    wsId: 'ws-r',
    body: 'Numbers from Method Note look promising.',
    version: 1,
    updatedAt: 900,
  },
  {
    id: 'n-3',
    title: 'Other Scope',
    scope: 'personal',
    body: 'Method Note here should not match across scopes.',
    version: 1,
    updatedAt: 800,
  },
];

describe('notes-workbench', () => {
  it('extracts headings and stats while ignoring fenced code', () => {
    const outline = extractOutline(NOTES[0]!.body);
    expect(outline).toEqual([
      { index: 0, text: 'Overview', level: 2, line: 1 },
      { index: 1, text: 'Results', level: 2, line: 4 },
    ]);
    const stats = computeNoteStats(NOTES[0]!.body);
    expect(stats.headings).toBe(2);
    expect(stats.lists).toBe(2);
    expect(stats.codeBlocks).toBe(1);
    expect(stats.readMinutes).toBe(1);
  });

  it('finds dangling wiki links and ignores fenced code brackets', () => {
    expect(findDanglingTargets(NOTES[0]!, NOTES)).toEqual(['Missing Paper']);
  });

  it('discovers same-scope unlinked mentions and wraps first hit cleanly', () => {
    const mentions = findUnlinkedMentions(NOTES[0]!, NOTES, new Set(), new Set());
    expect(mentions.map((m) => `${m.direction}:${m.noteTitle}->${m.targetTitle}`)).toEqual([
      'outgoing:Method Note->Baseline Run',
      'incoming:Baseline Run->Method Note',
    ]);
    expect(linkFirstMention('We ran baseline run yesterday.', 'Baseline Run')).toBe(
      'We ran [[Baseline Run|baseline run]] yesterday.',
    );
  });

  it('builds a radial graph with dangling and sibling nodes', () => {
    const graph = buildNoteGraph(NOTES[0]!, NOTES, [], [], true);
    expect(graph.nodes.some((n) => n.kind === 'center' && n.id === 'n-1')).toBe(true);
    expect(graph.nodes.some((n) => n.kind === 'dangling' && n.title === 'Missing Paper')).toBe(true);
    expect(graph.nodes.some((n) => n.kind === 'sibling' && n.id === 'n-2')).toBe(true);
    expect(graph.nodes.some((n) => n.id === 'n-3')).toBe(false);
  });

  it('computes lightweight line diffs for snapshots', () => {
    const d = diffLines('alpha\nbeta', 'alpha\ngamma\ndelta');
    expect(d.removed).toBe(1);
    expect(d.added).toBe(2);
  });
});
