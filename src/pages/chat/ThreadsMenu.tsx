import { useEffect, useMemo, useRef, useState } from 'react';
import {
  archiveConversation,
  deleteConversation,
  renameConversation,
  type Conversation,
} from '../../state/chat';
import { IconChevron, IconClose, IconPlus, IconUndo } from '../../components/icons';
import { IconButton } from '../../components/ui';
import s from './chat.module.css';

function relativeTime(createdAt: number): string {
  const minutes = Math.round((Date.now() - createdAt) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / (60 * 24))}d`;
}

/**
 * Floating Claude-style thread switcher anchored to the top-left header button.
 * Replaces the permanent second left sidebar so the canvas stays uninterrupted.
 */
export function ThreadsMenu({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDeleteActive,
  onClose,
}: {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDeleteActive: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editingId) onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, editingId]);

  const { activeThreads, archivedThreads } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (c: Conversation) => !q || c.title.toLowerCase().includes(q);
    return {
      activeThreads: conversations.filter((c) => !c.archivedAt && matches(c)),
      archivedThreads: conversations.filter((c) => Boolean(c.archivedAt) && matches(c)),
    };
  }, [conversations, query]);

  const commitRename = (id: string) => {
    if (draftTitle.trim()) renameConversation(id, draftTitle);
    setEditingId(null);
  };

  const renderRow = (c: Conversation, isArchived: boolean) => {
    const isEditing = editingId === c.id;
    const isCurrent = activeId === c.id;

    return (
      <div
        key={c.id}
        className={[s.threadRowWrap, isCurrent ? s.threadRowActive : ''].join(' ').trim()}
        data-conversation-row={c.id}
        data-archived={isArchived || undefined}
      >
        {isEditing ? (
          <input
            className={s.renameInput}
            value={draftTitle}
            autoFocus
            aria-label="Thread title"
            data-rename-input
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={() => commitRename(c.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename(c.id);
              if (e.key === 'Escape') setEditingId(null);
            }}
          />
        ) : (
          <button
            type="button"
            className={s.threadRow}
            aria-current={isCurrent || undefined}
            onClick={() => {
              onSelect(c.id);
              onClose();
            }}
            onDoubleClick={() => {
              setEditingId(c.id);
              setDraftTitle(c.title);
            }}
            title={`${c.title} (double-click to rename)`}
          >
            <span className={s.threadRowTitle}>{c.title}</span>
            <span className={s.threadRowMeta}>{relativeTime(c.createdAt)}</span>
          </button>
        )}

        {!isEditing ? (
          <span className={s.threadRowActions}>
            <IconButton
              label={isArchived ? `Restore ${c.title}` : `Archive ${c.title}`}
              className={s.threadActionBtn}
              data-thread-archive={c.id}
              onClick={(e) => {
                e.stopPropagation();
                archiveConversation(c.id, !isArchived);
              }}
            >
              {isArchived ? <IconUndo size={11} /> : <span className={s.archiveGlyph} aria-hidden>↓</span>}
            </IconButton>
            <IconButton
              label={`Delete ${c.title}`}
              className={s.threadDeleteBtn}
              data-thread-delete={c.id}
              onClick={(e) => {
                e.stopPropagation();
                const wasActive = activeId === c.id;
                deleteConversation(c.id);
                if (wasActive) onDeleteActive();
              }}
            >
              <IconClose size={11} />
            </IconButton>
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div ref={ref} className={s.threadsPopover} role="dialog" aria-label="Threads" data-threads-menu>
      <div className={s.threadsPopoverTop}>
        <button
          type="button"
          className={s.threadsNewRow}
          onClick={() => {
            onNew();
            onClose();
          }}
          data-new-thread
        >
          <IconPlus size={13} />
          <span>New thread</span>
        </button>
      </div>

      {conversations.length > 5 ? (
        <div className={s.threadsSearchWrap}>
          <input
            type="search"
            className={s.threadsSearch}
            placeholder="Filter threads…"
            aria-label="Filter threads"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      ) : null}

      <div className={s.threadsList}>
        {activeThreads.length === 0 && archivedThreads.length === 0 ? (
          <p className={s.threadsEmpty}>
            {query.trim() ? 'No matching threads.' : 'Your threads will appear here.'}
          </p>
        ) : (
          <>
            {activeThreads.map((c) => renderRow(c, false))}

            {archivedThreads.length > 0 ? (
              <div className={s.archiveGroup}>
                <button
                  type="button"
                  className={s.archiveToggle}
                  aria-expanded={archivedOpen}
                  onClick={() => setArchivedOpen((v) => !v)}
                  data-archive-toggle
                >
                  <IconChevron size={11} dir={archivedOpen ? 'down' : 'right'} />
                  <span>Archived</span>
                  <span className={s.threadRowMeta}>{archivedThreads.length}</span>
                </button>
                {archivedOpen ? archivedThreads.map((c) => renderRow(c, true)) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
