import { useEffect, useMemo, useState } from 'react';
import {
  buildNoteGraph,
  buildOfflineInsight,
  computeNoteStats,
  diffLines,
  extractOutline,
  findDanglingTargets,
  findUnlinkedMentions,
  linkFirstMention,
  type WorkbenchTab,
} from '../../lib/notes-workbench';
import { relativeTime } from '../../lib/relative';
import type { Note } from '../../data/types';
import { ask } from '../../services/ai/client';
import { useAiSelection } from '../../state/ai';
import { isBookmarked, toggleBookmark } from '../../state/bookmarks';
import { coworkersView, useCoworkers } from '../../state/coworkers';
import {
  saveNoteSnapshot,
  setWorkbenchTab,
  useNoteSnapshots,
  useWorkbenchTab,
} from '../../state/noteSnapshots';
import { pushToast } from '../../state/toast';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button } from '../../components/ui';
import { ModelSwitcher } from '../../shell/ModelSwitcher';
import s from './noteWorkbench.module.css';

type AiEntry = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} style={{ fontWeight: 600, color: 'var(--ink)' }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

function renderAiMarkdown(text: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return (
    <div className={s.aiMdText}>
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('## ')) {
          return (
            <div key={i} className={s.aiMdHeading}>
              {renderInlineBold(trimmed.slice(3))}
            </div>
          );
        }
        if (/^[-*] /.test(trimmed)) {
          return (
            <div key={i} className={s.aiMdBullet}>
              {renderInlineBold(trimmed.slice(2))}
            </div>
          );
        }
        return <div key={i}>{renderInlineBold(trimmed)}</div>;
      })}
    </div>
  );
}

export type NoteWorkbenchPanelProps = {
  note: Note;
  all: Note[];
  /** Live draft body while editing; falls back to persisted `note.body`. */
  liveBody: string;
  incoming: Note[];
  outgoing: Note[];
  scopeLabelOf: (n: Note) => string;
  onOpenNote: (id: string) => void;
  onCreateNote: (title: string) => void;
  onUpdateBody: (nextBody: string, reason: string) => void;
  onDuplicateNote: () => void;
  onDeleteNote: () => void;
};

export function NoteWorkbenchPanel({
  note,
  all,
  liveBody,
  incoming,
  outgoing,
  scopeLabelOf,
  onOpenNote,
  onCreateNote,
  onUpdateBody,
  onDuplicateNote,
  onDeleteNote,
}: NoteWorkbenchPanelProps) {
  const tab = useWorkbenchTab();
  useCoworkers();
  const coworkers = coworkersView();
  const selection = useAiSelection();
  const snapshots = useNoteSnapshots(note.id);

  /* Reading progress synced with `[data-scroll-region="notes-reader"]` */
  const [readPct, setReadPct] = useState(0);
  const [activeHeadingIdx, setActiveHeadingIdx] = useState<number>(0);

  /* Graph UI state */
  const [showSiblings, setShowSiblings] = useState(true);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);

  /* AI Copilot state */
  const [cwId, setCwId] = useState(coworkers[0]?.id ?? '');
  const [cwOpen, setCwOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiLogByNote, setAiLogByNote] = useState<Record<string, AiEntry[]>>({});

  /* Info / snapshot state */
  const [expandedSnapId, setExpandedSnapId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeCw = coworkers.find((c) => c.id === cwId) ?? coworkers[0];
  const aiLog = aiLogByNote[note.id] ?? [];

  const outline = useMemo(() => extractOutline(liveBody), [liveBody]);
  const stats = useMemo(() => computeNoteStats(liveBody), [liveBody]);
  const dangling = useMemo(
    () => findDanglingTargets({ ...note, body: liveBody }, all),
    [note, liveBody, all],
  );
  const mentions = useMemo(
    () =>
      findUnlinkedMentions(
        { ...note, body: liveBody },
        all,
        new Set(outgoing.map((n) => n.id)),
        new Set(incoming.map((n) => n.id)),
      ),
    [note, liveBody, all, outgoing, incoming],
  );
  const graph = useMemo(
    () =>
      buildNoteGraph(
        { ...note, body: liveBody },
        all,
        outgoing.map((n) => n.id),
        incoming.map((n) => n.id),
        showSiblings,
      ),
    [note, liveBody, all, outgoing, incoming, showSiblings],
  );

  const peerCandidates = useMemo(() => {
    const linked = new Set([note.id, ...outgoing.map((n) => n.id)]);
    return all
      .filter((n) => !linked.has(n.id) && n.scope === note.scope && n.wsId === note.wsId)
      .slice(0, 6);
  }, [all, note, outgoing]);

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>('[data-scroll-region="notes-reader"]');
    if (!scroller) return;
    const onScroll = () => {
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const pct = max <= 8 ? 100 : Math.round((scroller.scrollTop / max) * 100);
      setReadPct(Math.max(0, Math.min(100, pct)));

      const headingEls = scroller.querySelectorAll<HTMLElement>('[data-note-heading]');
      let current = 0;
      const topEdge = scroller.getBoundingClientRect().top + 110;
      headingEls.forEach((el) => {
        const idx = Number(el.dataset.noteHeading ?? 0);
        if (el.getBoundingClientRect().top <= topEdge) current = idx;
      });
      setActiveHeadingIdx(current);
    };
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [note.id, outline.length]);

  const jumpToHeading = (idx: number) => {
    const el = document.querySelector<HTMLElement>(`[data-note-heading="${idx}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeadingIdx(idx);
    }
  };

  const handleLinkMention = (targetTitle: string) => {
    const next = linkFirstMention(liveBody, targetTitle);
    onUpdateBody(next, `Linked [[${targetTitle}]]`);
    pushToast({ message: `Linked [[${targetTitle}]]`, tone: 'ok' });
  };

  const handleQuickLink = (targetTitle: string) => {
    const trimmed = liveBody.trimEnd();
    const next = trimmed ? `${trimmed}\n\nRelated: [[${targetTitle}]]` : `Related: [[${targetTitle}]]`;
    onUpdateBody(next, `Added link to [[${targetTitle}]]`);
    pushToast({ message: `Added [[${targetTitle}]] to note`, tone: 'ok' });
  };

  const runAi = async (
    label: string,
    kind: 'summarize' | 'critique' | 'actions' | 'links' | 'polish' | 'custom',
    prompt: string,
  ) => {
    if (aiBusy) return;
    const userMsg: AiEntry = { id: `u-${Date.now()}`, role: 'user', text: label };
    setAiLogByNote((prev) => ({ ...prev, [note.id]: [...(prev[note.id] ?? []), userMsg] }));
    setAiInput('');
    setAiBusy(true);

    const context = `You are ${activeCw?.name ?? 'a Thylas writing assistant'} helping with the note titled "${note.title}". Keep your answer concise, structured in Markdown, and directly actionable.\n\nNote body:\n${liveBody.slice(0, 6000)}\n\nRequest: ${prompt}`;
    const res = await ask(context, undefined, selection);
    setAiBusy(false);

    const replyText = res.ok
      ? res.answer.text
      : buildOfflineInsight({ ...note, body: liveBody }, kind, mentions, dangling);
    const botMsg: AiEntry = { id: `a-${Date.now()}`, role: 'assistant', text: replyText };
    setAiLogByNote((prev) => ({ ...prev, [note.id]: [...(prev[note.id] ?? []), botMsg] }));
  };

  const copyText = async (text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ message: toastMsg, tone: 'ok' });
    } catch {
      pushToast({ message: 'Clipboard blocked in this browser', tone: 'warn' });
    }
  };

  const downloadMarkdown = () => {
    const content = `# ${note.title}\n\n${liveBody}`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = note.title.replace(/[^a-z0-9\u4e00-\u9fa5_-]+/gi, '-').toLowerCase() || 'note';
    a.href = url;
    a.download = `${safeName}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ message: `Exported ${safeName}.md`, tone: 'ok' });
  };

  const saveManualSnapshot = () => {
    saveNoteSnapshot(note.id, note.version, liveBody, 'Manual checkpoint');
    pushToast({ message: `Saved snapshot v${note.version}`, tone: 'ok' });
  };

  const linkTotal = outgoing.length + incoming.length;
  const tabDefs: Array<{ id: WorkbenchTab; label: string; count?: number }> = [
    { id: 'outline', label: 'Outline', ...(outline.length > 0 ? { count: outline.length } : {}) },
    { id: 'graph', label: 'Graph', ...(linkTotal + dangling.length > 0 ? { count: linkTotal + dangling.length } : {}) },
    { id: 'ai', label: 'AI' },
    { id: 'info', label: 'Info' },
  ];

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div className={s.wrap} data-note-workbench>
      {/* Segmented 4-tab header */}
      <div className={s.tabs} role="tablist" aria-label="Note workbench tabs">
        {tabDefs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={[s.tabBtn, active ? s.tabBtnOn : ''].join(' ').trim()}
              onClick={() => setWorkbenchTab(item.id)}
              data-workbench-tab={item.id}
            >
              <span>{item.label}</span>
              {item.count !== undefined ? <span className={s.tabBadge}>{item.count}</span> : null}
            </button>
          );
        })}
      </div>

      {/* ================= OUTLINE ================= */}
      {tab === 'outline' ? (
        <div className={s.pane} data-workbench-pane="outline">
          <div className={s.progressCard}>
            <div className={s.progressRow}>
              <span>Reading progress</span>
              <span>{readPct}%</span>
            </div>
            <div className={s.progressTrack}>
              <div className={s.progressFill} style={{ width: `${readPct}%` }} />
            </div>
            <div className={s.statStrip}>
              <div className={s.statPill}>
                <span className={s.statVal}>{stats.words}</span>
                <span className={s.statLbl}>words</span>
              </div>
              <div className={s.statPill}>
                <span className={s.statVal}>{stats.readMinutes}m</span>
                <span className={s.statLbl}>read</span>
              </div>
              <div className={s.statPill}>
                <span className={s.statVal}>{stats.headings}</span>
                <span className={s.statLbl}>h2</span>
              </div>
              <div className={s.statPill}>
                <span className={s.statVal}>{stats.codeBlocks}</span>
                <span className={s.statLbl}>code</span>
              </div>
            </div>
          </div>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Document outline</span>
              <span className={s.secCount}>{outline.length}</span>
            </div>
            {outline.length === 0 ? (
              <p className={s.mutedText}>
                No <kbd>##</kbd> headings yet. Add sections to unlock one-click navigation.
              </p>
            ) : (
              <ul className={s.outlineList}>
                {outline.map((h) => (
                  <li key={h.index}>
                    <button
                      type="button"
                      className={[s.outlineBtn, activeHeadingIdx === h.index ? s.outlineBtnOn : '']
                        .join(' ')
                        .trim()}
                      onClick={() => jumpToHeading(h.index)}
                    >
                      <span className={s.outlineIdx}>{String(h.index + 1).padStart(2, '0')}</span>
                      <span className={s.outlineTxt}>{h.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {dangling.length > 0 ? (
            <section className={s.section}>
              <div className={s.secHead}>
                <span className={s.secTitle}>Unresolved links</span>
                <span className={s.secCount}>{dangling.length}</span>
              </div>
              {dangling.map((target) => (
                <div key={target} className={s.mentionCard}>
                  <div className={s.mentionTop}>
                    <span className={s.mentionTitle}>[[{target}]]</span>
                    <button
                      type="button"
                      className={[s.miniActionBtn, s.miniWarnBtn].join(' ')}
                      onClick={() => onCreateNote(target)}
                    >
                      + Create
                    </button>
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Unlinked mentions</span>
              <span className={s.secCount}>{mentions.length}</span>
            </div>
            {mentions.length === 0 ? (
              <p className={s.mutedText}>
                No unlinked note titles found in this scope yet.
              </p>
            ) : (
              mentions.map((m) => (
                <div key={`${m.direction}-${m.noteId}-${m.targetNoteId}`} className={s.mentionCard}>
                  <div className={s.mentionTop}>
                    <span className={s.mentionTitle}>
                      {m.direction === 'outgoing' ? m.targetTitle : m.noteTitle}
                    </span>
                    {m.direction === 'outgoing' ? (
                      <button
                        type="button"
                        className={s.miniActionBtn}
                        onClick={() => handleLinkMention(m.targetTitle)}
                        data-link-mention={m.targetTitle}
                      >
                        + Link
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={s.miniActionBtn}
                        onClick={() => onOpenNote(m.noteId)}
                      >
                        Open →
                      </button>
                    )}
                  </div>
                  <span className={s.mentionSnippet}>{m.snippet}</span>
                </div>
              ))
            )}
          </section>
        </div>
      ) : null}

      {/* ================= GRAPH ================= */}
      {tab === 'graph' ? (
        <div className={s.pane} data-workbench-pane="graph">
          <div className={s.secHead}>
            <span className={s.secTitle}>Local topology</span>
            <button
              type="button"
              className={[s.toggleMini, showSiblings ? s.toggleMiniOn : ''].join(' ').trim()}
              onClick={() => setShowSiblings((v) => !v)}
            >
              {showSiblings ? 'Scope: on' : 'Scope: off'}
            </button>
          </div>

          <div className={s.graphCard} data-note-graph>
            <svg className={s.graphSvg} viewBox="0 0 280 210" aria-label="Note link graph">
              {graph.edges.map((edge) => {
                const a = nodeMap.get(edge.from);
                const b = nodeMap.get(edge.to);
                if (!a || !b) return null;
                const lit = hoverNodeId === edge.from || hoverNodeId === edge.to;
                const stroke =
                  edge.kind === 'outgoing'
                    ? '#60a5fa'
                    : edge.kind === 'incoming'
                      ? '#f59e0b'
                      : '#94a3b8';
                return (
                  <line
                    key={edge.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={stroke}
                    strokeOpacity={lit ? 0.95 : edge.kind === 'dangling' ? 0.45 : 0.42}
                    strokeWidth={lit ? 1.8 : 1.2}
                    strokeDasharray={edge.kind === 'dangling' ? '3 3' : undefined}
                  />
                );
              })}

              {graph.nodes.map((node) => {
                const isCenter = node.kind === 'center';
                const fill =
                  node.kind === 'center'
                    ? '#34d399'
                    : node.kind === 'outgoing'
                      ? '#60a5fa'
                      : node.kind === 'incoming'
                        ? '#f59e0b'
                        : node.kind === 'both'
                          ? '#a78bfa'
                          : node.kind === 'dangling'
                            ? '#1f2328'
                            : '#525866';
                const stroke = node.kind === 'dangling' ? '#f59e0b' : 'rgba(255,255,255,0.18)';
                const r = isCenter ? 8 : node.kind === 'sibling' ? 4.5 : 6;
                const shortLabel =
                  node.title.length > 16 ? `${node.title.slice(0, 15)}…` : node.title;
                return (
                  <g
                    key={node.id}
                    className={s.graphNodeBtn}
                    onMouseEnter={() => setHoverNodeId(node.id)}
                    onMouseLeave={() => setHoverNodeId(null)}
                    onClick={() => {
                      if (node.kind === 'center') return;
                      if (node.noteId) onOpenNote(node.noteId);
                      else onCreateNote(node.title);
                    }}
                  >
                    {isCenter ? (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={15}
                        fill="rgba(52, 211, 153, 0.12)"
                        stroke="rgba(52, 211, 153, 0.35)"
                        strokeWidth={1}
                      />
                    ) : null}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={r}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={node.kind === 'dangling' ? 1.2 : 1}
                      strokeDasharray={node.kind === 'dangling' ? '2 2' : undefined}
                    />
                    <text
                      x={node.x}
                      y={node.y + (isCenter ? 24 : 15)}
                      textAnchor="middle"
                      fontSize={isCenter ? 9.5 : 8.5}
                      fill={
                        isCenter
                          ? '#eceef2'
                          : hoverNodeId === node.id
                            ? '#eceef2'
                            : 'rgba(200,204,212,0.7)'
                      }
                      fontFamily="var(--ui)"
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className={s.graphLegend}>
              <span className={s.legendItem}>
                <span className={s.legendDot} style={{ background: '#34d399' }} />
                Active
              </span>
              <span className={s.legendItem}>
                <span className={s.legendDot} style={{ background: '#60a5fa' }} />
                Out
              </span>
              <span className={s.legendItem}>
                <span className={s.legendDot} style={{ background: '#f59e0b' }} />
                In
              </span>
              <span className={s.legendItem}>
                <span className={s.legendDot} style={{ border: '1px dashed #f59e0b' }} />
                Missing
              </span>
              <span className={s.legendItem}>
                <span className={s.legendDot} style={{ background: '#525866' }} />
                Scope
              </span>
            </div>
          </div>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Links out</span>
              <span className={s.secCount}>{outgoing.length}</span>
            </div>
            {outgoing.length === 0 ? (
              <p className={s.mutedText}>No outgoing links yet.</p>
            ) : (
              <ul className={s.linkList}>
                {outgoing.map((n) => (
                  <li key={n.id}>
                    <button type="button" className={s.linkRow} onClick={() => onOpenNote(n.id)}>
                      <span className={s.linkTitle}>{n.title}</span>
                      <span className={s.linkMeta}>→</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Linked from</span>
              <span className={s.secCount}>{incoming.length}</span>
            </div>
            {incoming.length === 0 ? (
              <p className={s.mutedText}>Nothing links here yet.</p>
            ) : (
              <ul className={s.linkList}>
                {incoming.map((n) => (
                  <li key={n.id}>
                    <button type="button" className={s.linkRow} onClick={() => onOpenNote(n.id)}>
                      <span className={s.linkTitle}>{n.title}</span>
                      <span className={s.linkMeta}>←</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {peerCandidates.length > 0 ? (
            <section className={s.section}>
              <div className={s.secHead}>
                <span className={s.secTitle}>Quick link in scope</span>
              </div>
              <div className={s.chipGrid}>
                {peerCandidates.map((peer) => (
                  <button
                    key={peer.id}
                    type="button"
                    className={s.aiChip}
                    onClick={() => handleQuickLink(peer.title)}
                  >
                    + {peer.title}
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* ================= AI COPILOT ================= */}
      {tab === 'ai' ? (
        <div className={s.pane} data-workbench-pane="ai">
          <div className={s.cwPicker}>
            <button
              type="button"
              className={s.cwTrigger}
              aria-haspopup="listbox"
              aria-expanded={cwOpen}
              onClick={() => setCwOpen((v) => !v)}
            >
              {activeCw ? <CoworkerAvatar id={activeCw.id} size={20} /> : null}
              <span className={s.cwTriggerName}>{activeCw?.name ?? 'Coworker'}</span>
              <svg className={s.cwChevron} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                <path
                  d="M3 4.5 6 7.5 9 4.5"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {cwOpen ? (
              <>
                <div className={s.cwScrim} aria-hidden onClick={() => setCwOpen(false)} />
                <div className={s.cwMenu} role="listbox">
                  {coworkers.map((cw) => (
                    <button
                      key={cw.id}
                      type="button"
                      role="option"
                      aria-selected={cw.id === activeCw?.id}
                      className={[s.cwOption, cw.id === activeCw?.id ? s.cwOptionOn : '']
                        .join(' ')
                        .trim()}
                      onClick={() => {
                        setCwId(cw.id);
                        setCwOpen(false);
                      }}
                    >
                      <CoworkerAvatar id={cw.id} size={18} />
                      <span>{cw.name}</span>
                      {cw.id === activeCw?.id ? <span className={s.cwCheck}>✓</span> : null}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>

          <div className={s.chipGrid}>
            <button
              type="button"
              className={s.aiChip}
              onClick={() => void runAi('Summarize note', 'summarize', 'Write a concise TL;DR summary with key bullets.')}
              data-ai-chip="summarize"
            >
              Summarize
            </button>
            <button
              type="button"
              className={s.aiChip}
              onClick={() => void runAi('Critique structure', 'critique', 'Identify logic gaps, missing evidence, or clarity issues.')}
            >
              Critique
            </button>
            <button
              type="button"
              className={s.aiChip}
              onClick={() => void runAi('Extract actions', 'actions', 'Extract concrete next steps as Markdown checkboxes.')}
            >
              Actions
            </button>
            <button
              type="button"
              className={s.aiChip}
              onClick={() => void runAi('Suggest links', 'links', 'Suggest related concepts or notes to link with [[...]].')}
            >
              Suggest links
            </button>
          </div>

          <div className={s.aiStream}>
            {aiLog.length === 0 ? (
              <p className={s.mutedText}>
                Context-locked to “{note.title}” ({stats.words} words). Pick a quick action above or ask anything — responses can be appended straight into the note.
              </p>
            ) : (
              aiLog.map((msg) => (
                <div
                  key={msg.id}
                  className={[s.aiMsg, msg.role === 'user' ? s.aiMsgUser : s.aiMsgBot].join(' ')}
                >
                  {msg.role === 'assistant' ? renderAiMarkdown(msg.text) : <span>{msg.text}</span>}
                  {msg.role === 'assistant' ? (
                    <div className={s.aiMsgActions}>
                      <button
                        type="button"
                        className={s.miniActionBtn}
                        onClick={() => {
                          const next = `${liveBody.trimEnd()}\n\n${msg.text}`.trim();
                          onUpdateBody(next, 'Appended AI insight');
                          pushToast({ message: 'Appended to note', tone: 'ok' });
                        }}
                      >
                        + Append
                      </button>
                      <button
                        type="button"
                        className={s.toggleMini}
                        onClick={() => void copyText(msg.text, 'Copied insight')}
                      >
                        Copy
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
            {aiBusy ? <p className={s.mutedText}>Thinking…</p> : null}
          </div>

          <form
            className={s.aiComposer}
            onSubmit={(e) => {
              e.preventDefault();
              const q = aiInput.trim();
              if (!q) return;
              void runAi(q, 'custom', q);
            }}
          >
            <textarea
              className={s.aiTextarea}
              placeholder={`Ask ${activeCw?.name ?? 'AI'} about this note…`}
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  const q = aiInput.trim();
                  if (q) void runAi(q, 'custom', q);
                }
              }}
            />
            <div className={s.aiComposerFoot}>
              <div className={s.aiModelWrap}>
                <ModelSwitcher size="sm" align="left" placement="up" />
              </div>
              <div className={s.aiSendRow}>
                <span className={s.aiHintTiny}>Enter to send</span>
                <Button
                  className={s.aiAskBtn}
                  size="sm"
                  variant="primary"
                  type="submit"
                  disabled={aiBusy || !aiInput.trim()}
                >
                  Ask
                </Button>
              </div>
            </div>
          </form>
        </div>
      ) : null}

      {/* ================= INFO & SNAPSHOTS ================= */}
      {tab === 'info' ? (
        <div className={s.pane} data-workbench-pane="info">
          <div className={s.metaGrid}>
            <div className={s.metaCell}>
              <span className={s.metaKey}>Home</span>
              <span className={s.metaVal}>{scopeLabelOf(note)}</span>
            </div>
            <div className={s.metaCell}>
              <span className={s.metaKey}>Edited</span>
              <span className={s.metaVal}>{relativeTime(note.updatedAt)}</span>
            </div>
            <div className={s.metaCell}>
              <span className={s.metaKey}>Length</span>
              <span className={s.metaVal}>{stats.words} words</span>
            </div>
            <div className={s.metaCell}>
              <span className={s.metaKey}>Version</span>
              <span className={s.metaVal}>v{note.version}</span>
            </div>
          </div>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Quick actions</span>
            </div>
            <div className={s.actionRow}>
              <button
                type="button"
                className={s.actionTile}
                onClick={() => void copyText(`# ${note.title}\n\n${liveBody}`, 'Copied Markdown')}
              >
                Copy MD
              </button>
              <button type="button" className={s.actionTile} onClick={downloadMarkdown}>
                Export .md
              </button>
              <button type="button" className={s.actionTile} onClick={onDuplicateNote}>
                Duplicate
              </button>
              <button
                type="button"
                className={s.actionTile}
                onClick={() => {
                  toggleBookmark(note.id);
                  pushToast({
                    message: isBookmarked(note.id) ? 'Bookmarked note' : 'Removed bookmark',
                    tone: 'plain',
                  });
                }}
              >
                {isBookmarked(note.id) ? '★ Starred' : '☆ Star note'}
              </button>
            </div>
          </section>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Snapshots ({snapshots.length})</span>
              <button
                type="button"
                className={s.miniActionBtn}
                onClick={saveManualSnapshot}
                data-save-snapshot
              >
                + Save
              </button>
            </div>
            {snapshots.length === 0 ? (
              <p className={s.mutedText}>
                Click <strong>+ Save</strong> to capture a checkpoint before heavy edits.
              </p>
            ) : (
              snapshots.map((snap) => {
                const d = diffLines(snap.body, liveBody);
                const open = expandedSnapId === snap.id;
                return (
                  <div key={snap.id} className={s.snapCard}>
                    <div className={s.snapRow}>
                      <span className={s.snapTitle}>
                        v{snap.version}
                        {snap.label ? ` · ${snap.label}` : ''}
                      </span>
                      <span className={s.snapMeta}>{relativeTime(snap.savedAt)}</span>
                    </div>
                    <div className={s.snapRow}>
                      <span className={s.snapMeta}>
                        <span className={s.deltaAdd}>+{d.added}</span>{' '}
                        <span className={s.deltaDel}>-{d.removed}</span> lines
                      </span>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className={s.toggleMini}
                          onClick={() => setExpandedSnapId(open ? null : snap.id)}
                        >
                          {open ? 'Hide' : 'Diff'}
                        </button>
                        <button
                          type="button"
                          className={s.miniActionBtn}
                          onClick={() => {
                            onUpdateBody(snap.body, `Restored snapshot v${snap.version}`);
                            pushToast({ message: `Restored v${snap.version}`, tone: 'ok' });
                          }}
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                    {open ? (
                      <div className={s.diffBox}>
                        {d.lines.map((line, i) => (
                          <div
                            key={i}
                            className={
                              line.kind === 'add'
                                ? s.diffLineAdd
                                : line.kind === 'del'
                                  ? s.diffLineDel
                                  : s.diffLineSame
                            }
                          >
                            {line.kind === 'add' ? '+ ' : line.kind === 'del' ? '- ' : '  '}
                            {line.text || ' '}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </section>

          <section className={s.section}>
            <div className={s.secHead}>
              <span className={s.secTitle}>Danger zone</span>
            </div>
            {confirmDelete ? (
              <div className={s.deleteBox}>
                <p className={s.mutedText}>
                  This note will be permanently removed from this browser.
                </p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className={s.dangerBtn} onClick={onDeleteNote}>
                    Delete permanently
                  </button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={s.dangerBtn}
                onClick={() => setConfirmDelete(true)}
              >
                Delete note…
              </button>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
