import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { routes } from '../lib/routes';
import type { Tab } from '../lib/tabs';
import { filesInFolder, foldersIn, getFile, getWorkspace, filesIn } from '../data/selectors';
import type { FileItem } from '../data/types';
import { useApp, useRegisterTab } from '../state/app';
import {
  uploadFile,
  uploadFileItem,
  uploadsIn,
  useUploadObjectUrl,
  useUploads,
  whenUploadsHydrated,
} from '../state/uploads';

import { Button, EmptyState, Field, TypeGlyph, Badge } from '../components/ui';
import { ArtifactCover } from '../components/ArtifactCover';
import { IconBoards, IconChevron, IconDisclosure, IconFolder, IconNote, IconUpload } from '../components/icons';
import { WorkspaceLayout } from '../shell/layouts';
import g from '../styles/grammar.module.css';
import s from './files.module.css';
import { PreviewPane } from './files/PreviewPane';

type RowItem =
  | { key: string; kind: 'file'; file: FileItem }
  | { key: string; kind: 'tombstone'; tab: Tab };

function sourceLabel(file: FileItem): string {
  if (file.source.kind === 'produced') return `produced · ${file.source.runLabel}`;
  if (file.id.startsWith('up-')) return 'uploaded · this browser';
  return file.source.kind;
}

function FilePanel({ file, onOpen }: { file: FileItem; onOpen: () => void }) {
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
      <div className={s.panelActions}>
        <Button size="sm" variant="primary" onClick={onOpen}>
          Open
        </Button>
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
        <p className={s.panelQuiet}>
          References, not copies. Removing this file breaks these {file.usedBy.length}.
        </p>
      </div>
    </div>
  );
}

/** One owner for a deleted object: closing its tab removes both the tab and the
    row. There is no second dismissal state that could leave an orphan. */
function TombstonePanel({ tab, onDismiss }: { tab: Tab; onDismiss: () => void }) {
  return (
    <div className={s.panelInner}>
      <h3 className={s.panelName}>{tab.label}</h3>
      <p className={s.panelQuiet}>This file was deleted.</p>
      <div className={s.panelActions}>
        <Button size="sm" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}

export function FilesPage() {
  const { wsId = '' } = useParams();
  const navigate = useNavigate();
  const { panelOpen, togglePanel, tabs, closeObjectTab } = useApp();
  const ws = getWorkspace(wsId);
  const folders = foldersIn(wsId);
  const uploads = useUploads();
  const uploadInput = useRef<HTMLInputElement>(null);
  const [uploadMessage, setUploadMessage] = useState('');
  const [folderId, setFolderId] = useState<string | null>(folders[0]?.id ?? null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>(folders.map((f) => f.id));

  /* Materials view (P0-3): the design's thumbnail grid, with the dense list
     kept as a switch — both are projections of the same files. */
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');

  useEffect(() => {
    void whenUploadsHydrated();
  }, []);

  const rows = useMemo(() => {
    const local = uploadsIn(wsId, folderId).map((item) => uploadFileItem(item));
    return [...filesInFolder(wsId, folderId), ...local];
  }, [wsId, folderId, uploads]);

  const upload = async (picked: FileList | null) => {
    if (!picked?.length) return;
    const results = [];
    for (const file of Array.from(picked)) {
      results.push(await uploadFile(file, file, wsId, folderId));
    }
    const saved = results.filter((r) => r.ok).length;
    const firstFailure = results.find((r) => !r.ok);
    setUploadMessage(
      `${saved} saved here.${firstFailure && !firstFailure.ok ? ` ${firstFailure.message}` : ''}`,
    );
    if (uploadInput.current) uploadInput.current.value = '';
  };

  const tombstones = useMemo(
    () =>
      (tabs[`ws:${wsId}`] ?? []).filter(
        (t) => t.type === 'file' && t.missing && t.path.startsWith(`/w/${wsId}/files/`),
      ),
    [tabs, wsId],
  );
  const items = useMemo<RowItem[]>(() => {
    const all: RowItem[] = [
      ...rows.map((file) => ({ key: file.id, kind: 'file' as const, file })),
      ...tombstones.map((tab) => ({ key: tab.id, kind: 'tombstone' as const, tab })),
    ];
    const needle = query.trim().toLowerCase();
    return needle === ''
      ? all
      : all.filter((it) =>
          (it.kind === 'file' ? it.file.name : it.tab.label).toLowerCase().includes(needle),
        );
  }, [rows, tombstones, query]);

  const filesForFolder = (id: string): FileItem[] => [
    ...filesInFolder(wsId, id),
    ...uploadsIn(wsId, id).map((item) => uploadFileItem(item)),
  ];

  useEffect(() => {
    setFolderId(folders[0]?.id ?? null);
    setExpanded(folders.map((f) => f.id));
    // folder set changes only when the workspace changes
  }, [wsId]);

  useEffect(() => {
    setSelectedKey(rows[0]?.id ?? null);
  }, [rows]);

  const selected = items.find((it) => it.key === selectedKey) ?? null;
  const open = (file: FileItem) => navigate(routes.file(wsId, file.id));

  const onKey = (e: React.KeyboardEvent) => {
    if (!items.length) return;
    const i = Math.max(0, items.findIndex((it) => it.key === selectedKey));
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedKey(items[Math.min(items.length - 1, i + 1)]?.key ?? null);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedKey(items[Math.max(0, i - 1)]?.key ?? null);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedKey(items[0]?.key ?? null);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedKey(items[items.length - 1]?.key ?? null);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setSelectedKey(null);
    } else if (e.key === 'Enter' && selected?.kind === 'file') {
      e.preventDefault();
      open(selected.file);
    }
  };

  if (!ws) return <EmptyState title="Workspace not found" hint="It may have been archived. Recently lists what you can still reach." />;

  const ctx = `ws:${wsId}`;
  const panel = !selected ? (
    <EmptyState title="Nothing selected" hint="Choose a file in the list to see its details." />
  ) : selected.kind === 'file' ? (
    <FilePanel file={selected.file} onOpen={() => open(selected.file)} />
  ) : (
    <TombstonePanel tab={selected.tab} onDismiss={() => closeObjectTab(ctx, selected.tab.id)} />
  );

  return (
    <WorkspaceLayout
      wsId={wsId}
      panelTitle="Details"
      panelMeta={`${items.length} items`}
      panel={panel}
    >
      <div className={s.crumbs}>
        <Link className={s.crumbRoot} to={routes.workspace(wsId)}>
          {ws.name}
        </Link>
        <IconChevron size={11} />
        <span>{folders.find((f) => f.id === folderId)?.name ?? 'All files'}</span>
        <span className={s.crumbTail}>· {items.length} items</span>
        <div className={s.crumbsActions}>
          <input
            className={s.searchInput}
            placeholder="Search files"
            aria-label="Search files"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-file-search
          />
          <span className={s.viewToggle} role="group" aria-label="View">
            <button
              type="button"
              className={[s.viewBtn, view === 'grid' ? s.viewBtnOn : ''].join(' ')}
              aria-pressed={view === 'grid'}
              onClick={() => setView('grid')}
              data-view-grid
            >
              Grid
            </button>
            <button
              type="button"
              className={[s.viewBtn, view === 'list' ? s.viewBtnOn : ''].join(' ')}
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
              data-view-list
            >
              List
            </button>
          </span>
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
          <Button
            size="sm"
            icon={<IconUpload size={13} />}
            onClick={() => uploadInput.current?.click()}
            title="Save files in this browser"
            aria-describedby="files-limit"
            data-file-upload
          >
            Upload
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled
            title="Folder creation is not wired in this UI yet"
            aria-describedby="files-limit"
          >
            New folder
          </Button>
          {!panelOpen ? (
            <Button size="sm" variant="ghost" onClick={togglePanel}>
              Show details
            </Button>
          ) : null}
        </div>
      </div>

      <p className={g.limit} id="files-limit" role="status" data-file-upload-status>
        {uploadMessage || 'Uploads are saved in this browser (IndexedDB); server sync is not wired.'}
      </p>

      <div className={s.body}>
        <nav className={s.tree} aria-label="Folders" data-scroll-region="files-tree">
          {folders.map((folder) => {
            const count = filesForFolder(folder.id).length;
            const isOpen = expanded.includes(folder.id);
            const active = folder.id === folderId;
            return (
              <div key={folder.id}>
                <div className={[s.treeRow, active ? s.treeActive : ''].join(' ')}>
                  <button
                    type="button"
                    className={s.treeToggle}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${folder.name}`}
                    onClick={() =>
                      setExpanded((v) =>
                        v.includes(folder.id) ? v.filter((x) => x !== folder.id) : [...v, folder.id],
                      )
                    }
                  >
                    <span className={s.treeChevron} data-open={isOpen || undefined}>
                      <IconChevron size={11} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className={s.treeSelect}
                    onClick={() => {
                      setFolderId(folder.id);
                      setExpanded((v) => (v.includes(folder.id) ? v : [...v, folder.id]));
                    }}
                    aria-current={active ? 'true' : undefined}
                  >
                    <IconFolder size={13} />
                    <span className={s.treeName}>{folder.name}</span>
                    <span className={s.treeCount}>{count}</span>
                  </button>
                </div>
                {isOpen ? (
                  <div className={s.treeChildren}>
                    {filesForFolder(folder.id)
                      .slice(0, 4)
                      .map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          className={[s.treeChild, file.id === selectedKey ? s.treeChildActive : ''].join(' ')}
                          onClick={() => {
                            setFolderId(folder.id);
                            setSelectedKey(file.id);
                          }}
                          onDoubleClick={() => open(file)}
                        >
                          <span className={s.treeChildDot} />
                          <span className={s.treeChildName}>{file.name}</span>
                        </button>
                      ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          <p className={s.treeFoot}>
            {filesIn(wsId).length + uploadsIn(wsId).length} files · {folders.length} folders
          </p>
        </nav>

      {view === 'grid' ? (
        items.length === 0 ? (
          <EmptyState
            title={query.trim() ? '没有匹配的文件' : 'This folder is empty'}
            hint={query.trim() ? '换个关键词，或切回列表视图。' : 'No files yet.'}
          />
        ) : (
          <ul className={s.grid} data-files-grid>
            {items.map((item) =>
              item.kind === 'file' ? (
                <li key={item.key}>
                  <button
                    type="button"
                    className={[s.gcard, item.key === selectedKey ? s.gcardOn : ''].join(' ')}
                    data-file-card={item.file.id}
                    aria-selected={item.key === selectedKey}
                    onClick={() => setSelectedKey(item.key)}
                    onDoubleClick={() => open(item.file)}
                  >
                    <ArtifactCover kind={item.file.kind} size="md" className={s.gthumb} />
                    <span className={s.gname}>{item.file.name}</span>
                    <span className={s.gmeta}>
                      {item.file.size} · {item.file.updated}
                    </span>
                  </button>
                </li>
              ) : (
                <li key={item.key}>
                  <button
                    type="button"
                    className={[s.gcard, s.gcardTomb, item.key === selectedKey ? s.gcardOn : ''].join(' ')}
                    data-tombstone="true"
                    onClick={() => setSelectedKey(item.key)}
                  >
                    <ArtifactCover kind="txt" size="md" hue="clay" className={s.gthumb} />
                    <span className={s.gname}>{item.tab.label}</span>
                    <span className={s.gmeta}>deleted</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )
      ) : (
        <div
          className={s.tableWrap}
          tabIndex={0}
          onKeyDown={onKey}
          role="grid"
          aria-label="Files"
          data-scroll-region="files-table"
        >
          <div className={s.thead} role="row">
            <span className={s.colName} role="columnheader">Name</span>
            <span className={s.colSize} role="columnheader">Size</span>
            <span className={s.colUpdated} role="columnheader">Updated</span>
            <span className={s.colSource} role="columnheader">Source</span>
            <span className={s.colUsed} role="columnheader">Used by</span>
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="This folder is empty"
              hint="No files yet."
            />
          ) : (
            <div className={s.tbody} role="rowgroup">
              {items.map((item) =>
                item.kind === 'file' ? (
                  <button
                    key={item.key}
                    type="button"
                    role="row"
                    aria-selected={item.key === selectedKey}
                    className={[s.trow, item.key === selectedKey ? s.trowActive : ''].join(' ')}
                    onClick={() => setSelectedKey(item.key)}
                    onDoubleClick={() => open(item.file)}
                  >
                    <span className={s.colName} role="gridcell">
                      <TypeGlyph kind={item.file.kind} />
                      <span className={s.fileName}>{item.file.name}</span>
                      {item.file.source.kind === 'produced' ? <Badge>{item.file.source.runLabel}</Badge> : null}
                    </span>
                    <span className={[s.colSize, s.mono].join(' ')} role="gridcell">
                      {item.file.size}
                    </span>
                    <span className={[s.colUpdated, s.mono].join(' ')} role="gridcell">
                      {item.file.updated}
                    </span>
                    <span className={[s.colSource, s.monoDim].join(' ')} role="gridcell">
                      {sourceLabel(item.file)}
                    </span>
                    <span className={[s.colUsed, s.mono].join(' ')} role="gridcell">
                      {item.file.usedBy.length}
                    </span>
                  </button>
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    role="row"
                    aria-selected={item.key === selectedKey}
                    data-tombstone="true"
                    className={[s.trow, s.trowTombstone, item.key === selectedKey ? s.trowActive : ''].join(' ')}
                    onClick={() => setSelectedKey(item.key)}
                  >
                    <span className={s.colName} role="gridcell">
                      <TypeGlyph kind="txt" />
                      <span className={s.fileName}>{item.tab.label}</span>
                    </span>
                    <span className={[s.colSize, s.mono].join(' ')} role="gridcell">—</span>
                    <span className={[s.colUpdated, s.mono].join(' ')} role="gridcell">—</span>
                    <span className={[s.colSource, s.monoDim].join(' ')} role="gridcell">—</span>
                    <span className={[s.colUsed, s.mono].join(' ')} role="gridcell">deleted</span>
                  </button>
                ),
              )}
            </div>
          )}
        </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

export function FileDetailPage() {
  const { wsId = '', fileId = '' } = useParams();
  const navigate = useNavigate();
  const uploads = useUploads();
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

  return (
    <WorkspaceLayout wsId={wsId} panelTitle="Details" panel={<FilePanel file={file} onOpen={() => undefined} />}>
      <div className={s.previewHead}>
        <div className={s.crumbs}>
          <button type="button" className={s.crumbLink} onClick={() => navigate(routes.files(wsId))}>
            {ws.name}
          </button>
          <IconChevron size={11} />
          <span>{foldersIn(wsId).find((f) => f.id === file.folderId)?.name}</span>
          <IconChevron size={11} />
          <span>{file.name}</span>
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
            <p className={s.sheetLine}>{upload ? 'This file is stored in this browser.' : 'No file bytes are stored in this build.'}</p>
            <p className={s.sheetHint}>{upload ? 'This file type has no preview yet.' : 'No preview in this build.'}</p>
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
