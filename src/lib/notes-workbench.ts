/**
 * Pure domain logic for the Notes Workbench right sidebar:
 * - Live heading outline + block stats + reading time
 * - Dangling `[[wiki-links]]` detection
 * - Unlinked mention discovery (Obsidian-style bidirectional linking cues)
 * - Mini local knowledge-graph layout (radial SVG coordinates, zero deps)
 * - Lightweight line diff + local offline summary fallback
 *
 * Pure module: no DOM, no React, no storage, no `../data` imports.
 */

export type WorkbenchTab = 'outline' | 'graph' | 'ai' | 'info';

export type WorkbenchNoteLike = {
  id: string;
  title: string;
  scope: 'personal' | 'workspace';
  wsId?: string;
  body: string;
  version: number;
  updatedAt: number;
};

export type OutlineItem = {
  /** Index among `##` headings (matches `data-note-heading={index}` in NoteReader). */
  index: number;
  text: string;
  level: 2;
  /** Approximate line number in raw markdown (1-indexed). */
  line: number;
};

export type NoteStats = {
  words: number;
  chars: number;
  lines: number;
  readMinutes: number;
  headings: number;
  lists: number;
  codeBlocks: number;
  quotes: number;
};

export type UnlinkedMention = {
  /** Note that contains the unlinked mention. */
  noteId: string;
  noteTitle: string;
  /** Term matched inside the note body. */
  targetTitle: string;
  targetNoteId: string;
  /** Direction: `outgoing` means active note mentions another note without `[[ ]]`;
      `incoming` means another note mentions the active note without `[[ ]]`. */
  direction: 'outgoing' | 'incoming';
  snippet: string;
};

export type GraphNode = {
  id: string;
  title: string;
  kind: 'center' | 'outgoing' | 'incoming' | 'both' | 'dangling' | 'sibling';
  x: number;
  y: number;
  /** Set when node corresponds to an existing note; null for dangling `[[target]]`. */
  noteId: string | null;
};

export type GraphEdge = {
  id: string;
  from: string;
  to: string;
  kind: 'outgoing' | 'incoming' | 'dangling';
};

export type NoteSnapshot = {
  id: string;
  version: number;
  savedAt: number;
  body: string;
  label?: string;
};

export type DiffSummary = {
  added: number;
  removed: number;
  lines: Array<{ kind: 'same' | 'add' | 'del'; text: string }>;
};

const scopeKeyOf = (note: Pick<WorkbenchNoteLike, 'scope' | 'wsId'>): string =>
  note.scope === 'personal' ? 'personal' : `ws:${note.wsId ?? ''}`;

const WIKI_RE = /\[\[([^[\]]+?)\]\]/g;

function extractWikiTargets(body: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  let inFence = false;
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    WIKI_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = WIKI_RE.exec(line)) !== null) {
      const raw = (m[1] ?? '').split('|')[0]?.trim() ?? '';
      if (!raw) continue;
      const key = raw.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(raw);
      }
    }
  }
  return out;
}

export function extractOutline(markdown: string): OutlineItem[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const items: OutlineItem[] = [];
  let inFence = false;
  let headingIdx = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (line.startsWith('## ')) {
      const text = line.slice(3).trim();
      if (text) {
        items.push({ index: headingIdx, text, level: 2, line: i + 1 });
      }
      headingIdx += 1;
    }
  }
  return items;
}

export function computeNoteStats(markdown: string): NoteStats {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const trimmed = normalized.trim();
  const words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
  const chars = normalized.length;
  const lines = trimmed === '' ? 0 : normalized.split('\n').length;
  const readMinutes = words === 0 ? 0 : Math.max(1, Math.round(words / 220));

  let inFence = false;
  let headings = 0;
  let lists = 0;
  let codeBlocks = 0;
  let quotes = 0;

  for (const line of normalized.split('\n')) {
    if (line.trim().startsWith('```')) {
      if (!inFence) codeBlocks += 1;
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (line.startsWith('## ')) headings += 1;
    else if (/^[-*] /.test(line)) lists += 1;
    else if (line.startsWith('> ')) quotes += 1;
  }

  return { words, chars, lines, readMinutes, headings, lists, codeBlocks, quotes };
}

export function findDanglingTargets(
  note: WorkbenchNoteLike,
  allNotes: WorkbenchNoteLike[],
): string[] {
  const scope = scopeKeyOf(note);
  const existingTitles = new Set(
    allNotes
      .filter((n) => scopeKeyOf(n) === scope)
      .map((n) => n.title.trim().toLowerCase()),
  );
  return extractWikiTargets(note.body).filter(
    (target) => !existingTitles.has(target.toLowerCase()),
  );
}

function makeSnippet(text: string, idx: number, length: number): string {
  const start = Math.max(0, idx - 26);
  const end = Math.min(text.length, idx + length + 32);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

function findUnlinkedTermIndex(body: string, term: string): number {
  const needle = term.trim().toLowerCase();
  if (needle.length < 3) return -1;
  const lower = body.toLowerCase();
  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx === -1) return -1;
    /* Ignore hits already inside `[[...]]` or fenced code */
    const before = body.slice(Math.max(0, idx - 60), idx);
    const openBracket = before.lastIndexOf('[[');
    const closeBracket = before.lastIndexOf(']]');
    const insideWiki = openBracket > closeBracket;
    if (!insideWiki) {
      return idx;
    }
    pos = idx + needle.length;
  }
  return -1;
}

export function findUnlinkedMentions(
  note: WorkbenchNoteLike,
  allNotes: WorkbenchNoteLike[],
  alreadyOutgoingIds: Set<string>,
  alreadyIncomingIds: Set<string>,
): UnlinkedMention[] {
  const scope = scopeKeyOf(note);
  const peers = allNotes.filter((n) => n.id !== note.id && scopeKeyOf(n) === scope);
  const out: UnlinkedMention[] = [];

  for (const peer of peers) {
    if (!alreadyOutgoingIds.has(peer.id)) {
      const idx = findUnlinkedTermIndex(note.body, peer.title);
      if (idx !== -1) {
        out.push({
          noteId: note.id,
          noteTitle: note.title,
          targetTitle: peer.title,
          targetNoteId: peer.id,
          direction: 'outgoing',
          snippet: makeSnippet(note.body, idx, peer.title.length),
        });
      }
    }
    if (!alreadyIncomingIds.has(peer.id)) {
      const idx = findUnlinkedTermIndex(peer.body, note.title);
      if (idx !== -1) {
        out.push({
          noteId: peer.id,
          noteTitle: peer.title,
          targetTitle: note.title,
          targetNoteId: note.id,
          direction: 'incoming',
          snippet: makeSnippet(peer.body, idx, note.title.length),
        });
      }
    }
  }

  return out.slice(0, 8);
}

/** Wraps the first unlinked occurrence of `targetTitle` with `[[targetTitle]]`. */
export function linkFirstMention(body: string, targetTitle: string): string {
  const idx = findUnlinkedTermIndex(body, targetTitle);
  if (idx === -1) {
    const trimmed = body.trimEnd();
    return trimmed ? `${trimmed}\n\nRelated: [[${targetTitle}]]` : `Related: [[${targetTitle}]]`;
  }
  const matched = body.slice(idx, idx + targetTitle.length);
  const replacement =
    matched.toLowerCase() === targetTitle.toLowerCase() && matched !== targetTitle
      ? `[[${targetTitle}|${matched}]]`
      : `[[${targetTitle}]]`;
  return `${body.slice(0, idx)}${replacement}${body.slice(idx + targetTitle.length)}`;
}

/** Builds a centered radial SVG graph layout inside a `280×210` viewBox. */
export function buildNoteGraph(
  note: WorkbenchNoteLike,
  allNotes: WorkbenchNoteLike[],
  outgoingIds: string[],
  incomingIds: string[],
  showSiblings: boolean,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const cx = 140;
  const cy = 104;
  const scope = scopeKeyOf(note);
  const outSet = new Set(outgoingIds);
  const inSet = new Set(incomingIds);
  const noteMap = new Map(allNotes.map((n) => [n.id, n]));

  const nodes: GraphNode[] = [
    { id: note.id, title: note.title, kind: 'center', x: cx, y: cy, noteId: note.id },
  ];
  const edges: GraphEdge[] = [];

  const connectedIds = [...new Set([...outgoingIds, ...incomingIds])];
  const dangling = findDanglingTargets(note, allNotes).slice(0, 4);

  const ringCount = connectedIds.length + dangling.length;
  const rx = 98;
  const ry = 72;

  connectedIds.forEach((id, i) => {
    const target = noteMap.get(id);
    if (!target) return;
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, ringCount);
    const kind: GraphNode['kind'] =
      outSet.has(id) && inSet.has(id)
        ? 'both'
        : outSet.has(id)
          ? 'outgoing'
          : 'incoming';
    nodes.push({
      id,
      title: target.title,
      kind,
      x: Math.round(cx + Math.cos(angle) * rx),
      y: Math.round(cy + Math.sin(angle) * ry),
      noteId: target.id,
    });
    if (outSet.has(id)) {
      edges.push({ id: `out-${note.id}-${id}`, from: note.id, to: id, kind: 'outgoing' });
    }
    if (inSet.has(id)) {
      edges.push({ id: `in-${id}-${note.id}`, from: id, to: note.id, kind: 'incoming' });
    }
  });

  dangling.forEach((label, idx) => {
    const slot = connectedIds.length + idx;
    const angle = -Math.PI / 2 + (2 * Math.PI * slot) / Math.max(1, ringCount);
    const id = `dangling:${label.toLowerCase()}`;
    nodes.push({
      id,
      title: label,
      kind: 'dangling',
      x: Math.round(cx + Math.cos(angle) * (rx * 0.92)),
      y: Math.round(cy + Math.sin(angle) * (ry * 0.92)),
      noteId: null,
    });
    edges.push({ id: `dang-${id}`, from: note.id, to: id, kind: 'dangling' });
  });

  if (showSiblings) {
    const connectedSet = new Set([note.id, ...connectedIds]);
    const siblings = allNotes
      .filter((n) => scopeKeyOf(n) === scope && !connectedSet.has(n.id))
      .slice(0, 6);
    siblings.forEach((sib, idx) => {
      const offset = ringCount === 0 ? 0 : Math.PI / Math.max(2, siblings.length);
      const angle = offset - Math.PI / 2 + (2 * Math.PI * idx) / Math.max(1, siblings.length);
      const radiusFactor = ringCount === 0 ? 0.92 : 1.12;
      nodes.push({
        id: sib.id,
        title: sib.title,
        kind: 'sibling',
        x: Math.round(Math.max(24, Math.min(256, cx + Math.cos(angle) * rx * radiusFactor))),
        y: Math.round(Math.max(22, Math.min(188, cy + Math.sin(angle) * ry * radiusFactor))),
        noteId: sib.id,
      });
    });
  }

  return { nodes, edges };
}

/** Lightweight line diff for comparing a snapshot against the current note body. */
export function diffLines(before: string, after: string): DiffSummary {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');
  const aSet = new Map<string, number>();
  for (const line of a) aSet.set(line, (aSet.get(line) ?? 0) + 1);
  const bSet = new Map<string, number>();
  for (const line of b) bSet.set(line, (bSet.get(line) ?? 0) + 1);

  const lines: DiffSummary['lines'] = [];
  let added = 0;
  let removed = 0;

  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const left = a[i];
    const right = b[j];
    if (left === right && left !== undefined) {
      lines.push({ kind: 'same', text: left });
      i += 1;
      j += 1;
    } else if (left !== undefined && (right === undefined || (bSet.get(left) ?? 0) === 0)) {
      lines.push({ kind: 'del', text: left });
      removed += 1;
      i += 1;
    } else if (right !== undefined) {
      lines.push({ kind: 'add', text: right });
      added += 1;
      j += 1;
    }
  }

  return { added, removed, lines: lines.slice(0, 60) };
}

/** Local deterministic analysis fallback when `/api/ai` is offline. */
export function buildOfflineInsight(
  note: WorkbenchNoteLike,
  promptKind: 'summarize' | 'critique' | 'actions' | 'links' | 'polish' | 'custom',
  mentions: UnlinkedMention[],
  dangling: string[],
): string {
  const stats = computeNoteStats(note.body);
  const outline = extractOutline(note.body);
  const bullets = note.body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => /^[-*] /.test(l))
    .map((l) => l.slice(2).trim());

  if (promptKind === 'summarize') {
    const firstLine =
      note.body
        .split('\n')
        .map((l) => l.replace(/^#+\s*/, '').trim())
        .find((l) => l.length > 0 && !l.startsWith('```')) ?? 'This note is currently empty.';
    const secLine =
      outline.length > 0
        ? `Sections: ${outline.map((h) => h.text).join(' · ')}.`
        : 'Structure: single-block note (consider adding ## headings).';
    return `## Summary — ${note.title}\n\n${firstLine}\n\n- ${stats.words} words (~${stats.readMinutes} min read), ${stats.headings} sections, ${stats.lists} bullets\n- ${secLine}`;
  }

  if (promptKind === 'actions') {
    if (bullets.length > 0) {
      return `Extracted ${bullets.length} candidate item${bullets.length === 1 ? '' : 's'}:\n\n${bullets
        .slice(0, 6)
        .map((b) => `- [ ] ${b}`)
        .join('\n')}`;
    }
    return `No bullet lists found yet. Suggested next steps:\n\n- [ ] Add a brief TL;DR at the top of “${note.title}”\n- [ ] Break key claims into \`##\` sections\n- [ ] Link at least one related note with \`[[…]]\``;
  }

  if (promptKind === 'links') {
    const lines: string[] = [];
    if (mentions.length > 0) {
      lines.push(
        ...mentions.map((m) =>
          m.direction === 'outgoing'
            ? `- Link \`[[${m.targetTitle}]]\` inside this note`
            : `- Add backlink from “${m.noteTitle}” → \`[[${note.title}]]\``,
        ),
      );
    }
    if (dangling.length > 0) {
      lines.push(...dangling.map((d) => `- Uncreated target: \`[[${d}]]\` (create in Graph tab)`));
    }
    return lines.length > 0
      ? `Suggested knowledge links:\n\n${lines.join('\n')}`
      : `No unlinked mentions detected in this scope yet. Try linking related research notes with \`[[\`.`;
  }

  if (promptKind === 'critique') {
    const notes: string[] = [];
    if (stats.words < 80) notes.push('- Short draft — claims may lack supporting evidence or examples.');
    if (stats.headings === 0 && stats.words > 120) notes.push('- Long wall of text — split into scannable `##` sections.');
    if (stats.quotes === 0) notes.push('- No primary quote/source block cited yet.');
    if (dangling.length > 0) notes.push(`- ${dangling.length} unresolved link(s): ${dangling.join(', ')}.`);
    if (notes.length === 0) notes.push('- Structure looks balanced; check numeric claims and edge-case assumptions.');
    return `Quick structural critique (offline):\n\n${notes.join('\n')}`;
  }

  return `Local AI endpoint offline — note snapshot for “${note.title}”:\n\n- ${stats.words} words · ${stats.headings} headings · ${stats.codeBlocks} code blocks\n- ${dangling.length} unresolved link(s) · ${mentions.length} unlinked mention(s)`;
}
