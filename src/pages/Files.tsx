import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { routes } from '../lib/routes';
import { filesIn, foldersIn, getFile, getWorkspace } from '../data/selectors';
import type { FileItem, FileKind } from '../data/types';
import { useRegisterTab } from '../state/app';
import { isFileFavorite, toggleFileFavorite, useFileFavorites } from '../state/fileFavorites';
import {
  uploadFile,
  uploadFileItem,
  uploadsIn,
  useUploadObjectUrl,
  useUploads,
  whenUploadsHydrated,
} from '../state/uploads';
import { Badge, Button, EmptyState, Field, Tooltip, TypeGlyph } from '../components/ui';
import {
  IconBoards,
  IconCheck,
  IconChevron,
  IconDisclosure,
  IconFolder,
  IconNote,
  IconSearch,
  IconUpload,
} from '../components/icons';
import { createNote } from '../state/notes';
import { pushToast } from '../state/toast';
import { WorkspaceLayout } from '../shell/layouts';
import { FileCover, FolderCover } from './files/FileCover';
import { PreviewPane } from './files/PreviewPane';
import s from './files.module.css';

type FilterChip = 'recommended' | 'favorites' | 'folders' | 'images' | 'all';
type ViewMode = 'grid' | 'list';
type CardSize = 'sm' | 'md' | 'lg';

type LibraryPrefs = {
  view: ViewMode;
  cardSize: CardSize;
  showName: boolean;
};

const VIEW_KEY = 'thylas:library-view:v1';
const DEFAULT_PREFS: LibraryPrefs = { view: 'grid', cardSize: 'md', showName: true };

function readPrefs(): LibraryPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<LibraryPrefs>;
    return {
      view: p.view === 'list' ? 'list' : 'grid',
      cardSize: p.cardSize === 'sm' || p.cardSize === 'lg' ? p.cardSize : 'md',
      showName: p.showName !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(next: LibraryPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function sourceLabel(file: FileItem): string {
  if (file.source.kind === 'produced') return `produced · ${file.source.runLabel}`;
  if (file.id.startsWith('up-')) return 'uploaded · this browser';
  return file.source.kind;
}

const ALL_KINDS: FileKind[] = ['pdf', 'md', 'txt', 'csv', 'json', 'parquet', 'png'];

export function FilesPage() {
  const { wsId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const ws = getWorkspace(wsId);
  const folders = foldersIn(wsId);
  const uploads = useUploads();
  const favorites = useFileFavorites();
  const uploadInput = useRef<HTMLInputElement>(null);

  const [prefs, setPrefs] = useState<LibraryPrefs>(readPrefs);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<FileKind | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'seed'>('all');
  const [menu, setMenu] = useState<'filter' | 'folders' | 'new' | 'options' | null>(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [focusIndex, setFocusIndex] = useState(0);

  const urlFilter = searchParams.get('filter') as FilterChip | null;
  const activeChip: FilterChip =
    urlFilter === 'favorites' || urlFilter === 'folders' || urlFilter === 'images' || urlFilter === 'all'
      ? urlFilter
      : 'recommended';
  const activeFolderId = searchParams.get('folder') || null;
  const urlView = searchParams.get('view');
  const view: ViewMode = urlView === 'list' ? 'list' : urlView === 'grid' ? 'grid' : prefs.view;

  useEffect(() => {
    void whenUploadsHydrated();
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const updateQuery = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true });
  };

  const setViewMode = (mode: ViewMode) => {
    const next = { ...prefs, view: mode };
    setPrefs(next);
    savePrefs(next);
    updateQuery({ view: mode });
  };

  const patchPrefs = (patch: Partial<LibraryPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  };

  const allFiles = useMemo(() => {
    const localSorted = [...uploadsIn(wsId)]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((item) => uploadFileItem(item));
    const seeds = filesIn(wsId);
    return [...localSorted, ...seeds];
  }, [wsId, uploads]);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const items = useMemo(() => {
    let list = allFiles;

    if (activeChip === 'favorites') {
      list = list.filter((f) => favorites.includes(f.id));
    } else if (activeChip === 'images') {
      list = list.filter((f) => f.kind === 'png');
    } else if (activeChip === 'folders' && activeFolderId) {
      list = list.filter((f) => f.folderId === activeFolderId);
    }

    if (kindFilter !== 'all') {
      list = list.filter((f) => f.kind === kindFilter);
    }
    if (sourceFilter === 'local') {
      list = list.filter((f) => f.id.startsWith('up-'));
    } else if (sourceFilter === 'seed') {
      list = list.filter((f) => !f.id.startsWith('up-'));
    }

    const needle = query.trim().toLowerCase();
    if (needle) {
      list = list.filter((f) => {
        const folderName = f.folderId ? (folderNameById.get(f.folderId) ?? '') : '';
        return f.name.toLowerCase().includes(needle) || folderName.toLowerCase().includes(needle);
      });
    }
    return list;
  }, [allFiles, activeChip, activeFolderId, favorites, kindFilter, sourceFilter, query, folderNameById]);

  const upload = async (picked: FileList | null) => {
    if (!picked?.length) return;
    const results = [];
    for (const file of Array.from(picked)) {
      results.push(await uploadFile(file, file, wsId, activeFolderId));
    }
    const saved = results.filter((r) => r.ok).length;
    const firstFailure = results.find((r) => !r.ok);
    setUploadStatus(
      `${saved} saved locally.${firstFailure && !firstFailure.ok ? ` ${firstFailure.message}` : ''}`,
    );
    if (saved > 0) {
      pushToast({ message: `Uploaded ${saved} file${saved === 1 ? '' : 's'}`, tone: 'ok' });
    }
    if (uploadInput.current) uploadInput.current.value = '';
  };

  const createWorkspaceNote = () => {
    const note = createNote({ scope: 'workspace', wsId, title: 'Untitled note' });
    pushToast({ message: 'Created workspace note', tone: 'ok' });
    navigate(routes.note(note.id));
  };

  const showFolderCards =
    !activeFolderId &&
    query.trim() === '' &&
    kindFilter === 'all' &&
    sourceFilter === 'all' &&
    (activeChip === 'recommended' || activeChip === 'all' || activeChip === 'folders');

  const visibleFolders = view === 'grid' && showFolderCards ? folders : [];
  const totalCount = visibleFolders.length + items.length;

  const open = (file: FileItem) => navigate(routes.file(wsId, file.id));

  const onGridKey = (e: React.KeyboardEvent) => {
    if (!items.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[focusIndex];
      if (target) open(target);
    }
  };

  if (!ws) {
    return (
      <EmptyState
        title="Workspace not found"
        hint="It may have been archived. Recently lists what you can still reach."
      />
    );
  }

  const activeFiltersCount = (kindFilter !== 'all' ? 1 : 0) + (sourceFilter !== 'all' ? 1 : 0);

  return (
    <WorkspaceLayout wsId={wsId}>
      <div className={s.libraryPage} data-files-library>
        <div className={s.libraryInner}>
          <input
            ref={uploadInput}
            type="file"
            multiple
            accept=".pdf,.csv,.md,.parquet,.json,.png,.txt"
            className={s.hiddenInput}
            aria-label="Upload files to this browser"
            data-file-upload-input
            onChange={(e) => void upload(e.currentTarget.files)}
          />

          {/* Top search & view utility bar matching airy reference */}
          <div className={s.topBar}>
            <div className={s.menuAnchor}>
              <button
                type="button"
                className={[s.iconCtrl, activeFiltersCount > 0 || menu === 'filter' ? s.iconCtrlOn : ''].join(' ').trim()}
                aria-label="Filter library"
                title="Filter by kind or source"
                aria-expanded={menu === 'filter'}
                onClick={() => setMenu((m) => (m === 'filter' ? null : 'filter'))}
                data-library-filter
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
                  <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
                </svg>
              </button>
              {menu === 'filter' ? (
                <div className={s.popover} role="dialog" aria-label="Filter library">
                  <p className={s.popoverTitle}>Kind</p>
                  <div className={s.popoverPills}>
                    <button
                      type="button"
                      className={[s.miniPill, kindFilter === 'all' ? s.miniPillOn : ''].join(' ').trim()}
                      onClick={() => setKindFilter('all')}
                    >
                      All
                    </button>
                    {ALL_KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={[s.miniPill, kindFilter === k ? s.miniPillOn : ''].join(' ').trim()}
                        onClick={() => setKindFilter(k)}
                      >
                        {k.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <p className={s.popoverTitle} style={{ marginTop: 10 }}>Source</p>
                  <div className={s.popoverPills}>
                    {(['all', 'local', 'seed'] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        className={[s.miniPill, sourceFilter === src ? s.miniPillOn : ''].join(' ').trim()}
                        onClick={() => setSourceFilter(src)}
                      >
                        {src === 'all' ? 'All' : src === 'local' ? 'Uploaded' : 'Workspace'}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <span className={s.viewGroup} role="group" aria-label="View">
              <button
                type="button"
                className={[s.iconCtrl, view === 'grid' ? s.iconCtrlOn : ''].join(' ').trim()}
                aria-label="Grid view"
                aria-pressed={view === 'grid'}
                onClick={() => setViewMode('grid')}
                data-view-grid
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
                  <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
                  <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
                </svg>
              </button>
              <button
                type="button"
                className={[s.iconCtrl, view === 'list' ? s.iconCtrlOn : ''].join(' ').trim()}
                aria-label="List view"
                aria-pressed={view === 'list'}
                onClick={() => setViewMode('list')}
                data-view-list
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
                  <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.8 4h.2M2.8 8h.2M2.8 12h.2" />
                </svg>
              </button>
            </span>

            <div className={s.menuAnchor}>
              <button
                type="button"
                className={[s.iconCtrl, menu === 'options' ? s.iconCtrlOn : ''].join(' ').trim()}
                aria-label="Display options"
                title="Display options"
                aria-expanded={menu === 'options'}
                onClick={() => setMenu((m) => (m === 'options' ? null : 'options'))}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
                  <path d="M2.5 5h11M2.5 11h11" />
                  <circle cx="6" cy="5" r="1.5" fill="var(--bg-paper)" />
                  <circle cx="10.5" cy="11" r="1.5" fill="var(--bg-paper)" />
                </svg>
              </button>
              {menu === 'options' ? (
                <div className={s.popover} role="dialog" aria-label="Display options">
                  <p className={s.popoverTitle}>Card size</p>
                  <div className={s.popoverPills}>
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={[s.miniPill, prefs.cardSize === sz ? s.miniPillOn : ''].join(' ').trim()}
                        onClick={() => patchPrefs({ cardSize: sz })}
                      >
                        {sz === 'sm' ? 'Compact' : sz === 'md' ? 'Default' : 'Large'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={s.menuRow}
                    style={{ marginTop: 8 }}
                    onClick={() => patchPrefs({ showName: !prefs.showName })}
                  >
                    <span>Show filenames</span>
                    {prefs.showName ? <span className={s.menuCheck}><IconCheck size={12} /></span> : null}
                  </button>
                </div>
              ) : null}
            </div>

            <label className={s.searchPill}>
              <IconSearch size={14} />
              <input
                type="search"
                className={s.searchInput}
                placeholder="Search"
                aria-label="Search files"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-file-search
              />
            </label>
          </div>

          {/* Main gallery header: Folder/Workspace breadcrumb + count & grouped 3-icon capsule */}
          <header className={s.toolbar}>
            <div className={s.titleGroup}>
              {activeFolderId ? (
                <>
                  <button
                    type="button"
                    className={s.titleCrumb}
                    onClick={() => updateQuery({ filter: 'all', folder: null })}
                  >
                    {ws.name}
                  </button>
                  <span className={s.titleSlash}>/</span>
                  <h1 className={s.title}>{folderNameById.get(activeFolderId) ?? 'Folder'}</h1>
                </>
              ) : (
                <h1 className={s.title}>{ws.name}</h1>
              )}
              <span className={s.itemTotal}>
                {totalCount} item{totalCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className={s.actionCapsule} role="group" aria-label="Library actions">
              <Tooltip label="New note" side="bottom">
                <button
                  type="button"
                  className={s.capsuleBtn}
                  aria-label="New note"
                  onClick={createWorkspaceNote}
                >
                  <IconNote size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Browse folders" side="bottom">
                <button
                  type="button"
                  className={s.capsuleBtn}
                  aria-label="Browse folders"
                  onClick={() => updateQuery({ filter: 'folders', folder: null })}
                >
                  <IconFolder size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Upload files" side="bottom">
                <button
                  type="button"
                  className={s.capsuleBtn}
                  aria-label="Upload files"
                  onClick={() => uploadInput.current?.click()}
                  data-file-upload
                >
                  <IconUpload size={15} />
                </button>
              </Tooltip>
            </div>
          </header>

        {/* Five filter chips */}
        <div className={s.chipRow} role="tablist" aria-label="Library filters">
          {(
            [
              { id: 'recommended', label: 'Recommended' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'folders', label: activeFolderId ? (folderNameById.get(activeFolderId) ?? 'Folders') : 'Folders' },
              { id: 'images', label: 'Images' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((chip) => {
            const on = activeChip === chip.id;
            if (chip.id === 'folders') {
              return (
                <div key={chip.id} className={s.menuAnchor}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={[s.filterChip, on ? s.filterChipOn : ''].join(' ').trim()}
                    onClick={() => {
                      updateQuery({ filter: 'folders' });
                      setMenu((m) => (m === 'folders' ? null : 'folders'));
                    }}
                    data-chip="folders"
                  >
                    <span>{chip.label}</span>
                    <IconChevron size={10} dir="down" />
                  </button>
                  {menu === 'folders' ? (
                    <div className={[s.popover, s.popoverLeft].join(' ')} role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        className={s.menuRow}
                        onClick={() => {
                          updateQuery({ filter: 'folders', folder: null });
                          setMenu(null);
                        }}
                      >
                        <span>All folders</span>
                        {!activeFolderId ? <span className={s.menuCheck}><IconCheck size={12} /></span> : null}
                      </button>
                      {folders.map((folder) => (
                        <button
                          key={folder.id}
                          type="button"
                          role="menuitem"
                          className={s.menuRow}
                          onClick={() => {
                            updateQuery({ filter: 'folders', folder: folder.id });
                            setMenu(null);
                          }}
                        >
                          <span>{folder.name}</span>
                          {activeFolderId === folder.id ? <span className={s.menuCheck}><IconCheck size={12} /></span> : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            }
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={[s.filterChip, on ? s.filterChipOn : ''].join(' ').trim()}
                onClick={() => {
                  setMenu(null);
                  updateQuery({ filter: chip.id, folder: null });
                }}
                data-chip={chip.id}
              >
                {chip.label}
              </button>
            );
          })}

          {uploadStatus ? (
            <span className={s.uploadToast} role="status" data-file-upload-status>
              {uploadStatus}
            </span>
          ) : null}
        </div>

        {/* Main content: full-width square grid or clean table */}
        {visibleFolders.length === 0 && items.length === 0 ? (
          <div className={s.emptyWrap}>
            {query.trim() ? (
              <EmptyState
                title="No matching files"
                hint="Try another search term or switch back to All."
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setQuery('');
                      updateQuery({ filter: 'all', folder: null });
                    }}
                  >
                    Show all
                  </Button>
                }
              />
            ) : activeChip === 'favorites' ? (
              <EmptyState
                title="No favorite files yet"
                hint="Star any file from its card or detail page to keep it here."
              />
            ) : activeChip === 'images' ? (
              <EmptyState
                title="No images yet"
                hint="Upload a PNG to see full-bleed image cards in the library."
                action={
                  <Button size="sm" variant="primary" onClick={() => uploadInput.current?.click()}>
                    Upload files
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="This library is empty"
                hint="Upload files into this workspace to get started."
                action={
                  <Button size="sm" variant="primary" onClick={() => uploadInput.current?.click()}>
                    Upload files
                  </Button>
                }
              />
            )}
          </div>
        ) : view === 'grid' ? (
          <ul
            className={s.grid}
            data-size={prefs.cardSize}
            data-files-grid
            tabIndex={0}
            onKeyDown={onGridKey}
          >
            {visibleFolders.map((folder) => {
              const count = allFiles.filter((f) => f.folderId === folder.id).length;
              return (
                <li key={`folder-${folder.id}`}>
                  <FolderCover
                    folder={folder}
                    itemCount={count}
                    onOpen={() => updateQuery({ filter: 'folders', folder: folder.id })}
                  />
                </li>
              );
            })}
            {items.map((file, idx) => (
              <li key={file.id}>
                <FileCover
                  file={file}
                  showName={prefs.showName}
                  selected={idx === focusIndex}
                  favorite={favorites.includes(file.id)}
                  onOpen={() => open(file)}
                  onToggleFavorite={() => toggleFileFavorite(file.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className={s.tableWrap} role="grid" aria-label="Files" data-scroll-region="files-table">
            <div className={s.thead} role="row">
              <span className={s.colName} role="columnheader">Name</span>
              <span className={s.colKind} role="columnheader">Kind</span>
              <span className={s.colSize} role="columnheader">Size</span>
              <span className={s.colUpdated} role="columnheader">Updated</span>
              <span className={s.colFolder} role="columnheader">Folder</span>
              <span className={s.colSource} role="columnheader">Source</span>
            </div>
            <div className={s.tbody} role="rowgroup">
              {items.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  role="row"
                  className={s.trow}
                  onClick={() => open(file)}
                >
                  <span className={s.colName} role="gridcell">
                    <TypeGlyph kind={file.kind} />
                    <span className={s.fileName}>{file.name}</span>
                    {file.source.kind === 'produced' ? <Badge>{file.source.runLabel}</Badge> : null}
                  </span>
                  <span className={[s.colKind, s.monoDim].join(' ')} role="gridcell">
                    {file.kind.toUpperCase()}
                  </span>
                  <span className={[s.colSize, s.mono].join(' ')} role="gridcell">
                    {file.size}
                  </span>
                  <span className={[s.colUpdated, s.mono].join(' ')} role="gridcell">
                    {file.updated}
                  </span>
                  <span className={[s.colFolder, s.monoDim].join(' ')} role="gridcell">
                    {file.folderId ? (folderNameById.get(file.folderId) ?? '—') : '—'}
                  </span>
                  <span className={[s.colSource, s.monoDim].join(' ')} role="gridcell">
                    {sourceLabel(file)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}

function FileDetailPanel({ file }: { file: FileItem }) {
  return (
    <div className={s.panelInner}>
      <div className={s.panelTitleRow}>
        <TypeGlyph kind={file.kind} />
        <h3 className={s.panelName}>{file.name}</h3>
      </div>
      <div className={s.panelFields}>
        <Field label="Size">{file.size}</Field>
        <Field label="Updated">{file.updated}</Field>
        <Field label="Source">{sourceLabel(file)}</Field>
        <Field label="Folder">{foldersIn(file.wsId).find((f) => f.id === file.folderId)?.name ?? '—'}</Field>
      </div>
      <div className={s.panelSection}>
        <div className={s.panelSectionHead}>
          <span>Used by</span>
          <span className={s.panelCount}>{file.usedBy.length}</span>
        </div>
        {file.usedBy.length === 0 ? (
          <p className={s.panelQuiet}>Nothing references this file yet.</p>
        ) : (
          <ul className={s.refList}>
            {file.usedBy.map((ref) => (
              <li key={`${ref.kind}-${ref.id}`} className={s.refRow}>
                <span className={s.refKind}>
                  {ref.kind === 'board' ? (
                    <IconBoards size={11} />
                  ) : ref.kind === 'process' ? (
                    <IconDisclosure size={11} />
                  ) : (
                    <IconNote size={11} />
                  )}
                </span>
                <span className={s.refLabel}>{ref.label}</span>
                <span className={s.refMeta}>{ref.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function FileDetailPage() {
  const { wsId = '', fileId = '' } = useParams();
  const navigate = useNavigate();
  const uploads = useUploads();
  useFileFavorites();
  const upload = uploads.find((item) => item.id === fileId);
  const uploadUrl = useUploadObjectUrl(upload?.id);

  const file = getFile(fileId) ?? (upload ? uploadFileItem(upload, uploadUrl) : undefined);
  const ws = getWorkspace(wsId);

  useEffect(() => {
    void whenUploadsHydrated();
  }, []);

  useRegisterTab(
    `ws:${wsId}`,
    file ? { type: 'file', label: file.name, path: routes.file(wsId, fileId) } : null,
  );

  if (!file || !ws) {
    return <EmptyState title="File not found" hint="This tab stays open so you can see where it was." />;
  }

  const fav = isFileFavorite(file.id);

  return (
    <WorkspaceLayout wsId={wsId} panelTitle="Details" panel={<FileDetailPanel file={file} />}>
      <div className={s.previewHead}>
        <div className={s.crumbs}>
          <button type="button" className={s.crumbLink} onClick={() => navigate(routes.files(wsId))}>
            Library
          </button>
          <IconChevron size={11} />
          <span>{file.name}</span>
          <div className={s.detailActions}>
            <Button
              size="sm"
              variant={fav ? 'primary' : 'quiet'}
              onClick={() => toggleFileFavorite(file.id)}
              data-file-favorite-btn
            >
              {fav ? 'Favorited' : 'Favorite'}
            </Button>
          </div>
        </div>
        <h1 className={s.previewTitle}>{file.name}</h1>
        <p className={s.previewMeta}>
          {file.kind.toUpperCase()} · {file.size} · {file.updated} · {sourceLabel(file)}
        </p>
      </div>

      {file.preview ? (
        <PreviewPane file={file} preview={file.preview} local={upload !== undefined} />
      ) : (
        <div className={s.sheetWrap}>
          <div className={s.sheet}>
            <p className={s.sheetLine}>
              {upload ? 'This file is stored in this browser.' : 'No file bytes are stored in this build.'}
            </p>
            <p className={s.sheetHint}>
              {upload ? 'This file type has no preview yet.' : 'No preview in this build.'}
            </p>
            <div className={s.sheetRule} />
            <div className={s.sheetFields}>
              <Field label="Kind">{file.kind.toUpperCase()}</Field>
              <Field label="Size">{file.size}</Field>
              <Field label="Produced by">{file.source.kind === 'produced' ? file.source.runLabel : '—'}</Field>
              <Field label="References">{file.usedBy.length}</Field>
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
