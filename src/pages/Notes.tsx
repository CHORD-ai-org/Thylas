import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '../lib/routes';
import { relativeTime } from '../lib/relative';
import { buildBacklinks, outgoing } from '../lib/markdown/backlinks';
import { getWorkspace } from '../data/selectors';
import { USER } from '../data/mock';
import { createNote, getNoteById, removeNote, renameNote, saveNote, useNotes } from '../state/notes';
import { isBookmarked, toggleBookmark, useBookmarks } from '../state/bookmarks';
import { setNotesView, useNotesUi, type NotesView } from '../state/notesUi';
import { saveNoteSnapshot } from '../state/noteSnapshots';
import { clearNoteEmoji, setNoteEmoji, useNoteEmojis } from '../state/noteEmojis';
import { NoteEmojiPicker } from '../components/NoteEmojiPicker';
import { pushToast } from '../state/toast';
import { displayNameOf, useUser } from '../state/user';
import type { Note } from '../data/types';
import { useApp, useRegisterTab } from '../state/app';
import { RecentGlyph } from '../components/RecentGlyph';
import { Button, EmptyState } from '../components/ui';
import { IconChevron, IconPanel, IconPlus, IconSearch } from '../components/icons';
import { TabStrip } from '../shell/TabStrip';
import { ContextPanel } from '../shell/ContextPanel';
import { NoteReader } from './notes/NoteReader';
import { NoteWorkbenchPanel } from './notes/NoteWorkbenchPanel';
import type { NoteEditorHandle } from './notes/NoteEditor';
import g from '../styles/grammar.module.css';
import s from './notes.module.css';

/* CodeMirror is 174 KB gzip on its own. Most visits read and never type, so the
   editor is loaded the first time someone presses Edit rather than on every
   page load. The shell stays at 157 KB. */
const NoteEditor = lazy(() => import('./notes/NoteEditor').then((m) => ({ default: m.NoteEditor })));

function scopeLabel(note: Note): string {
  return note.scope === 'personal' ? 'Personal' : (getWorkspace(note.wsId)?.name ?? 'Workspace');
}

const scopeOf = (note: Note): string => (note.scope === 'personal' ? 'personal' : (note.wsId ?? ''));

function excerptOf(body: string): string {
  const first = body
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find((line) => line.length > 0 && !line.startsWith('```'));
  if (!first) return 'Empty note';
  return first.length > 120 ? `${first.slice(0, 118).trimEnd()}…` : first;
}

const SAVE_IDLE = 800;
const SEARCH_IDLE = 200;

export function NotesPage() {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const { panelOpen, togglePanel, markDirty } = useApp();
  const user = useUser();
  const all = useNotes();
  useBookmarks();
  const emojis = useNoteEmojis();
  const ui = useNotesUi();
  const [emojiOpen, setEmojiOpen] = useState(false);
  const userInitial = (displayNameOf(user, USER.name).trim()[0] ?? 'C').toUpperCase();
  const [scope, setScope] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [findQuery, setFindQuery] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  const note = noteId ? all.find((n) => n.id === noteId) : undefined;

  useRegisterTab('notes', note ? { type: 'note', label: note.title, path: routes.note(note.id) } : null);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<'clean' | 'dirty' | 'saved' | 'conflict'>('clean');
  const [conflict, setConflict] = useState<Note | null>(null);
  const [showTheirs, setShowTheirs] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const editor = useRef<NoteEditorHandle | null>(null);
  const baseVersion = useRef(0);

  const scopes = useMemo(() => {
    const ids = new Set(all.map(scopeOf));
    return ['all', ...Array.from(ids)];
  }, [all]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(query), SEARCH_IDLE);
    return () => window.clearTimeout(handle);
  }, [query]);

  /* Close the floating switcher on outside click or Escape. */
  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [switcherOpen]);

  const needle = debounced.trim().toLowerCase();
  const visible = all.filter((n) => {
    if (scope !== 'all' && scopeOf(n) !== scope) return false;
    if (needle === '') return true;
    return n.title.toLowerCase().includes(needle) || n.body.toLowerCase().includes(needle);
  });

  const findNeedle = findQuery.trim().toLowerCase();
  const searchResults =
    findNeedle === ''
      ? []
      : all.filter(
          (n) => n.title.toLowerCase().includes(findNeedle) || n.body.toLowerCase().includes(findNeedle),
        );

  const bookmarked = all.filter((n) => isBookmarked(n.id));
  const indexList =
    ui.view === 'bookmarks'
      ? bookmarked.filter((n) => {
          if (scope !== 'all' && scopeOf(n) !== scope) return false;
          if (needle === '') return true;
          return n.title.toLowerCase().includes(needle) || n.body.toLowerCase().includes(needle);
        })
      : visible;

  const store = (id: string) => getNoteById(id);

  const flush = (id: string, body: string) => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const current = store(id);
    if (!current) return;
    if (current.body === body) {
      setSaved('clean');
      markDirty(routes.note(id), false);
      return;
    }
    const result = saveNote(id, body, baseVersion.current);
    if (result.ok) {
      saveNoteSnapshot(id, current.version, current.body);
      baseVersion.current = result.note.version;
      setSaved('saved');
      setConflict(null);
      markDirty(routes.note(id), false);
    } else {
      setConflict(result.theirs);
      setSaved('conflict');
      markDirty(routes.note(id), true);
    }
  };

  const startEdit = () => {
    if (!note) return;
    baseVersion.current = note.version;
    setDraft(note.body);
    setTitleDraft(note.title);
    setTitleError(null);
    setConflict(null);
    setSaved('clean');
    setEditing(true);
  };

  const exitEdit = () => {
    if (note) flush(note.id, draft);
    setEditing(false);
  };

  const onChange = (body: string) => {
    setDraft(body);
    setSaved('dirty');
    if (note) markDirty(routes.note(note.id), true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (note) flush(note.id, body);
    }, SAVE_IDLE);
  };

  const commitTitle = () => {
    if (!note) return;
    const next = titleDraft.trim();
    if (next === note.title) return;
    const result = renameNote(note.id, next);
    if (!result.ok) {
      setTitleError(
        result.reason === 'duplicate'
          ? 'Another note in this scope already has that title.'
          : 'That title is not usable.',
      );
      setTitleDraft(note.title);
      return;
    }
    setTitleError(null);
  };

  const unsaved = editing && note ? draft !== note.body : false;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const openNote = (id: string) => {
    if (editing && note) flush(note.id, draft);
    setEditing(false);
    setSwitcherOpen(false);
    navigate(routes.note(id));
  };

  const addNote = (title?: string) => {
    const created = createNote(
      title === undefined
        ? scope === 'all' || scope === 'personal'
          ? { scope: 'personal' }
          : { scope: 'workspace', wsId: scope }
        : note
          ? { scope: note.scope, ...(note.wsId === undefined ? {} : { wsId: note.wsId }), title }
          : { scope: 'personal', title },
    );
    setSwitcherOpen(false);
    navigate(routes.note(created.id));
    baseVersion.current = created.version;
    setEditing(true);
    setDraft('');
    setTitleDraft(created.title);
    setSaved('clean');
  };

  const deleteNote = () => {
    if (!note) return;
    markDirty(routes.note(note.id), false);
    removeNote(note.id);
    setEditing(false);
    navigate(routes.notes());
  };

  const onListKeys = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-note-row]')];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (at === -1) return;
    e.preventDefault();
    const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, at + 1) : Math.max(0, at - 1);
    rows[next]?.focus();
  };

  /* Ctrl/Cmd + Shift + B toggles the Notes switcher popover when reading a note. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSwitcherOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const backlinkIds = note ? (buildBacklinks(all).get(note.id) ?? []) : [];
  const incoming = backlinkIds
    .map((id) => all.find((n) => n.id === id))
    .filter((n): n is Note => n !== undefined);
  const outgoingNotes = note
    ? outgoing(note, all)
        .map((id) => all.find((n) => n.id === id))
        .filter((n): n is Note => n !== undefined)
    : [];
  const linkTitles = note
    ? all.filter((n) => scopeOf(n) === scopeOf(note) && n.id !== note.id).map((n) => n.title)
    : [];

  const updateBodyFromWorkbench = (nextBody: string, reason: string) => {
    if (!note) return;
    if (editing) {
      setDraft(nextBody);
      editor.current?.replaceBody(nextBody);
      flush(note.id, nextBody);
      return;
    }
    saveNoteSnapshot(note.id, note.version, note.body, reason);
    const res = saveNote(note.id, nextBody, note.version);
    if (res.ok) {
      baseVersion.current = res.note.version;
      setSaved('saved');
    } else {
      pushToast({ message: 'Could not apply change — note changed elsewhere', tone: 'warn' });
    }
  };

  const duplicateCurrentNote = () => {
    if (!note) return;
    const copy = createNote({
      scope: note.scope,
      ...(note.wsId === undefined ? {} : { wsId: note.wsId }),
      title: `${note.title} (Copy)`,
    });
    saveNote(copy.id, editing ? draft : note.body, copy.version);
    pushToast({ message: `Duplicated as “${copy.title}”`, tone: 'ok' });
    navigate(routes.note(copy.id));
  };

  const saveLabel =
    saved === 'dirty'
      ? 'Unsaved changes'
      : saved === 'saved'
        ? 'Saved'
        : saved === 'conflict'
          ? 'Not saved — this note changed elsewhere'
          : 'Saved automatically';

  const emptyMessage = needle
    ? `No note matches “${debounced.trim()}” in ${scope === 'all' ? 'any scope' : (getWorkspace(scope)?.name ?? 'Personal')}.`
    : 'No note in this scope yet.';

  const renderPopoverRows = (list: Note[], emptyText: string) => (
    <ul className={s.popoverList} onKeyDown={onListKeys} aria-label="Note list">
      {list.map((n, i) => (
        <li key={n.id} className={s.noteRowWrap}>
          <button
            type="button"
            data-note-row
            tabIndex={n.id === noteId || (noteId === undefined && i === 0) ? 0 : -1}
            className={[s.noteRow, n.id === noteId ? s.noteRowOn : ''].join(' ')}
            aria-current={n.id === noteId ? 'page' : undefined}
            onClick={() => openNote(n.id)}
          >
            <span className={s.noteRowTitle}>
              {emojis[n.id] ? `${emojis[n.id]} ` : ''}
              {n.title}
            </span>
            <span className={s.noteRowMeta}>
              {scopeLabel(n)} · {relativeTime(n.updatedAt)}
            </span>
          </button>
          <button
            type="button"
            className={[s.starBtn, isBookmarked(n.id) ? s.starBtnOn : ''].join(' ')}
            aria-label={isBookmarked(n.id) ? `Remove ${n.title} from bookmarks` : `Bookmark ${n.title}`}
            title={isBookmarked(n.id) ? 'Remove bookmark' : 'Add bookmark'}
            onClick={() => toggleBookmark(n.id)}
          >
            {isBookmarked(n.id) ? '★' : '☆'}
          </button>
        </li>
      ))}
      {list.length === 0 ? <li className={s.listEmpty}>{emptyText}</li> : null}
    </ul>
  );

  const switcherTabs: { id: NotesView; label: string }[] = [
    { id: 'files', label: 'All' },
    { id: 'search', label: 'Search' },
    { id: 'bookmarks', label: `Bookmarks${bookmarked.length ? ` (${bookmarked.length})` : ''}` },
  ];

  return (
    <>
      <TabStrip ctx="notes" variant="notes" />
      <div className={s.body}>
        <main className={s.stage} data-scroll-region="notes-reader">
          {note ? (
            <>
              <div className={s.topBar}>
                <div className={s.topLeft} ref={switcherRef}>
                  <button
                    type="button"
                    className={[s.switcherBtn, switcherOpen ? s.switcherBtnOpen : ''].join(' ')}
                    aria-expanded={switcherOpen}
                    aria-haspopup="dialog"
                    onClick={() => setSwitcherOpen((v) => !v)}
                    data-notes-toggle
                  >
                    <span>Notes</span>
                    <span className={s.switcherCount}>{all.length}</span>
                    <IconChevron size={12} dir="down" />
                  </button>
                  <button
                    type="button"
                    className={s.iconBtn}
                    onClick={() => addNote()}
                    aria-label="New note"
                    title="New note"
                  >
                    <IconPlus size={14} />
                  </button>

                  {switcherOpen ? (
                    <div
                      className={s.switcherPopover}
                      role="dialog"
                      aria-label="Notes switcher"
                      data-notes-panel
                    >
                      <div className={s.popoverHeader}>
                        <div className={s.popoverTabs} role="tablist" aria-label="Notes view">
                          {switcherTabs.map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={ui.view === tab.id}
                              className={[s.popoverTab, ui.view === tab.id ? s.popoverTabOn : ''].join(' ')}
                              onClick={() => setNotesView(tab.id)}
                              data-notes-view={tab.id}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className={s.popoverNewBtn}
                          onClick={() => addNote()}
                        >
                          <IconPlus size={12} />
                          <span>New</span>
                        </button>
                      </div>

                      {ui.view === 'files' ? (
                        <>
                          <div className={s.popoverControls}>
                            <div className={s.popoverSearch}>
                              <IconSearch size={13} />
                              <input
                                className={s.popoverSearchInput}
                                type="search"
                                value={query}
                                placeholder="Filter notes…"
                                aria-label="Search notes"
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setQuery('');
                                }}
                              />
                            </div>
                            <div className={s.filters}>
                              {scopes.map((id) => (
                                <button
                                  key={id}
                                  type="button"
                                  className={[s.filter, scope === id ? s.filterOn : ''].join(' ')}
                                  aria-pressed={scope === id}
                                  onClick={() => setScope(id)}
                                >
                                  {id === 'all' ? 'All' : id === 'personal' ? 'Personal' : (getWorkspace(id)?.name ?? id)}
                                </button>
                              ))}
                            </div>
                          </div>
                          {renderPopoverRows(visible, emptyMessage)}
                          <p className={s.popoverFoot}>
                            {visible.length} of {all.length} notes · <button type="button" className={s.footLink} onClick={() => { setSwitcherOpen(false); navigate(routes.notes()); }}>View all</button>
                          </p>
                        </>
                      ) : null}

                      {ui.view === 'search' ? (
                        <>
                          <div className={s.popoverControls}>
                            <div className={s.popoverSearch}>
                              <IconSearch size={13} />
                              <input
                                className={s.popoverSearchInput}
                                type="search"
                                value={findQuery}
                                placeholder="Search titles and text…"
                                aria-label="Find in notes"
                                autoFocus
                                onChange={(e) => setFindQuery(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setFindQuery('');
                                }}
                              />
                            </div>
                          </div>
                          {findQuery.trim() !== '' ? (
                            renderPopoverRows(searchResults, 'No notes match your search.')
                          ) : (
                            <p className={s.listEmpty}>Type to search across all note titles and text.</p>
                          )}
                        </>
                      ) : null}

                      {ui.view === 'bookmarks' ? (
                        renderPopoverRows(bookmarked, 'No bookmarks yet. Star a note to keep it here.')
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className={s.topRight}>
                  <button
                    type="button"
                    className={[s.starBtn, isBookmarked(note.id) ? s.starBtnOn : ''].join(' ')}
                    aria-label={isBookmarked(note.id) ? 'Remove bookmark' : 'Add bookmark'}
                    title={isBookmarked(note.id) ? 'Remove bookmark' : 'Add bookmark'}
                    onClick={() => toggleBookmark(note.id)}
                    data-note-star
                  >
                    {isBookmarked(note.id) ? '★' : '☆'}
                  </button>
                  {editing ? (
                    <Button size="sm" variant="primary" onClick={exitEdit}>
                      Done
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={startEdit}>
                      Edit
                    </Button>
                  )}
                  <button
                    type="button"
                    className={[s.iconBtn, panelOpen ? s.iconBtnOn : ''].join(' ')}
                    aria-label={panelOpen ? 'Hide note details' : 'Show note details'}
                    aria-pressed={panelOpen}
                    title="Note details & links"
                    onClick={togglePanel}
                  >
                    <IconPanel size={15} />
                  </button>
                </div>
              </div>

              <div className={s.readerWrap}>
                <article className={s.reader} data-notion-doc>
                  {/* Clickable Notion icon / emoji picker above the document title */}
                  <div className={s.docGlyphWrap}>
                    <button
                      type="button"
                      className={s.docGlyph}
                      aria-label={emojis[note.id] ? 'Change note icon' : 'Add note icon'}
                      title={emojis[note.id] ? 'Change emoji' : 'Add emoji'}
                      onClick={() => setEmojiOpen((v) => !v)}
                      data-note-icon-btn
                    >
                      {emojis[note.id] ? (
                        <span className={s.docEmoji} aria-hidden>
                          {emojis[note.id]}
                        </span>
                      ) : (
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path
                            d="M6.2 2.8h7.2L19 8.4v11.2a1.6 1.6 0 0 1-1.6 1.6H6.2a1.6 1.6 0 0 1-1.6-1.6V4.4a1.6 1.6 0 0 1 1.6-1.6Z"
                            stroke="currentColor"
                            strokeWidth="1.65"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M13.2 2.8v5.8H19"
                            stroke="currentColor"
                            strokeWidth="1.65"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                    {!emojis[note.id] ? <span className={s.docIconHint}>Add icon</span> : null}
                    {emojiOpen ? (
                      <NoteEmojiPicker
                        value={emojis[note.id]}
                        onSelect={(em) => {
                          setNoteEmoji(note.id, em);
                          pushToast({ message: `Set icon ${em}`, tone: 'ok' });
                        }}
                        onClear={() => clearNoteEmoji(note.id)}
                        onClose={() => setEmojiOpen(false)}
                      />
                    ) : null}
                  </div>

                  {/* Title row + quiet right-aligned "+ Add page" ghost control */}
                  <div className={s.docTitleRow}>
                    {editing ? (
                      <input
                        className={s.titleInput}
                        value={titleDraft}
                        placeholder="New document"
                        aria-label="Note title"
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={commitTitle}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitTitle();
                            editor.current?.focus();
                          }
                        }}
                      />
                    ) : (
                      <h1
                        className={[
                          s.title,
                          note.title === 'Untitled' || note.title === 'New document'
                            ? s.titlePlaceholder
                            : '',
                        ]
                          .join(' ')
                          .trim()}
                        onClick={startEdit}
                        title="Click to edit title"
                      >
                        {note.title}
                      </h1>
                    )}

                    <button
                      type="button"
                      className={s.addPageBtn}
                      onClick={() => addNote()}
                      data-note-add-page
                    >
                      <IconPlus size={13} />
                      <span>Add page</span>
                    </button>
                  </div>

                  {/* Quiet Notion byline: tiny avatar + Created/Edited timestamp */}
                  <p className={s.byline} data-save={editing ? saved : undefined}>
                    <span className={s.bylineAvatar} aria-hidden>
                      {userInitial}
                    </span>
                    <span>
                      {editing
                        ? saveLabel
                        : note.version <= 1
                          ? `Created ${relativeTime(note.updatedAt)}`
                          : `Edited ${relativeTime(note.updatedAt)}`}
                    </span>
                    <span className={s.bylineSep} aria-hidden>
                      ·
                    </span>
                    <span>{scopeLabel(note)}</span>
                  </p>

                  {titleError ? (
                    <p className={g.banner} role="alert">
                      <span>{titleError}</span>
                    </p>
                  ) : null}

                  {conflict ? (
                    <div className={s.conflict} role="alert">
                      <p className={s.conflictText}>Your text is still here — nothing has been overwritten.</p>
                      <div className={s.conflictActions}>
                        <Button
                          size="sm"
                          onClick={() => {
                            if (!note) return;
                            const forced = saveNote(note.id, draft, conflict.version);
                            if (forced.ok) {
                              baseVersion.current = forced.note.version;
                              setConflict(null);
                              setSaved('saved');
                              markDirty(routes.note(note.id), false);
                            }
                          }}
                        >
                          Keep mine
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            if (!note) return;
                            baseVersion.current = conflict.version;
                            setDraft(conflict.body);
                            editor.current?.replaceBody(conflict.body);
                            setConflict(null);
                            setSaved('clean');
                            markDirty(routes.note(note.id), false);
                          }}
                        >
                          Load theirs
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setShowTheirs((v) => !v)}>
                          {showTheirs ? 'Hide theirs' : 'Show both'}
                        </Button>
                      </div>
                      {showTheirs ? <pre className={s.theirs}>{conflict.body}</pre> : null}
                    </div>
                  ) : null}

                  <div className={s.docBody}>
                    {editing ? (
                      <>
                        <Suspense fallback={<p className={s.editorHint}>Loading the editor…</p>}>
                          <NoteEditor
                            key={note.id}
                            ref={editor}
                            initialBody={note.body}
                            onChange={onChange}
                            onEscape={exitEdit}
                            linkTitles={linkTitles}
                          />
                        </Suspense>
                        <p className={s.editorHint}>
                          Markdown · saves automatically · <kbd>/</kbd> commands · <kbd>[[</kbd> link note · <kbd>Esc</kbd> done
                        </p>
                      </>
                    ) : (
                      <NoteReader
                        note={note}
                        all={all}
                        onOpen={openNote}
                        onCreate={(title) => addNote(title)}
                        onStartEdit={startEdit}
                      />
                    )}
                  </div>
                </article>
              </div>
            </>
          ) : (
            <div className={s.indexWrap}>
              <header className={s.indexHead}>
                <div>
                  <h1 className={s.indexTitle}>Notes</h1>
                  <p className={s.indexSub}>
                    {all.length} notes across personal and workspace scopes
                  </p>
                </div>
                <Button variant="primary" icon={<IconPlus size={14} />} onClick={() => addNote()}>
                  New note
                </Button>
              </header>

              <div className={s.indexControls}>
                <div className={s.indexSearch}>
                  <IconSearch size={14} />
                  <input
                    className={s.indexSearchInput}
                    type="search"
                    value={query}
                    placeholder="Search titles and text…"
                    aria-label="Search notes"
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setQuery('');
                    }}
                  />
                </div>

                <div className={s.chipRow} role="toolbar" aria-label="Filter notes">
                  <button
                    type="button"
                    className={[s.chipBtn, ui.view !== 'bookmarks' && scope === 'all' ? s.chipBtnOn : ''].join(' ')}
                    aria-pressed={ui.view !== 'bookmarks' && scope === 'all'}
                    onClick={() => {
                      setNotesView('files');
                      setScope('all');
                    }}
                    data-notes-view="files"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className={[s.chipBtn, ui.view === 'bookmarks' ? s.chipBtnOn : ''].join(' ')}
                    aria-pressed={ui.view === 'bookmarks'}
                    onClick={() => setNotesView('bookmarks')}
                    data-notes-view="bookmarks"
                  >
                    Bookmarked{bookmarked.length > 0 ? ` (${bookmarked.length})` : ''}
                  </button>
                  {scopes
                    .filter((id) => id !== 'all')
                    .map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={[s.chipBtn, ui.view !== 'bookmarks' && scope === id ? s.chipBtnOn : ''].join(' ')}
                        aria-pressed={ui.view !== 'bookmarks' && scope === id}
                        onClick={() => {
                          setNotesView('files');
                          setScope(id);
                        }}
                      >
                        {id === 'personal' ? 'Personal' : (getWorkspace(id)?.name ?? id)}
                      </button>
                    ))}
                </div>
              </div>

              {indexList.length === 0 ? (
                <div className={s.indexEmpty}>
                  <EmptyState
                    title={ui.view === 'bookmarks' ? 'No bookmarked notes' : needle ? 'Nothing matches' : 'No notes yet'}
                    hint={
                      ui.view === 'bookmarks'
                        ? 'Star a note while reading or browsing to keep it here.'
                        : needle
                          ? `No note matches “${debounced.trim()}”. Clear the search or widen the scope.`
                          : 'Start a note with New note. Notes written inside a workspace live here alongside personal ones.'
                    }
                    action={
                      ui.view !== 'bookmarks' && !needle ? (
                        <Button variant="primary" icon={<IconPlus size={14} />} onClick={() => addNote()}>
                          New note
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <ul className={s.indexList} onKeyDown={onListKeys} aria-label="Note list">
                  {indexList.map((n, i) => (
                    <li key={n.id} className={s.indexItem}>
                      <button
                        type="button"
                        data-note-row
                        tabIndex={i === 0 ? 0 : -1}
                        className={s.indexRow}
                        onClick={() => openNote(n.id)}
                      >
                        <span className={s.indexGlyph}>
                          {emojis[n.id] ? (
                            <span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden>
                              {emojis[n.id]}
                            </span>
                          ) : (
                            <RecentGlyph kind="note" size={18} />
                          )}
                        </span>
                        <div className={s.indexRowMain}>
                          <span className={s.indexRowTitle}>{n.title}</span>
                          <span className={s.indexRowExcerpt}>{excerptOf(n.body)}</span>
                        </div>
                        <span className={s.indexRowMeta}>
                          {scopeLabel(n)} · {relativeTime(n.updatedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={[s.starBtn, s.indexStar, isBookmarked(n.id) ? s.starBtnOn : ''].join(' ')}
                        aria-label={isBookmarked(n.id) ? `Remove ${n.title} from bookmarks` : `Bookmark ${n.title}`}
                        title={isBookmarked(n.id) ? 'Remove bookmark' : 'Add bookmark'}
                        onClick={() => toggleBookmark(n.id)}
                      >
                        {isBookmarked(n.id) ? '★' : '☆'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </main>

        {panelOpen && note ? (
          <ContextPanel ctx="notes" title="Workbench">
            <NoteWorkbenchPanel
              note={note}
              all={all}
              liveBody={editing ? draft : note.body}
              incoming={incoming}
              outgoing={outgoingNotes}
              scopeLabelOf={scopeLabel}
              onOpenNote={openNote}
              onCreateNote={(title) => addNote(title)}
              onUpdateBody={updateBodyFromWorkbench}
              onDuplicateNote={duplicateCurrentNote}
              onDeleteNote={deleteNote}
            />
          </ContextPanel>
        ) : null}
      </div>
    </>
  );
}
