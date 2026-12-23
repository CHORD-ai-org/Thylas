import { useState } from 'react';
import { formatChars } from '../../lib/context-budget';
import type { ContextSnapshot } from '../../lib/chat';
import type { DriftReport } from '../../services/chat/snapshot';
import { IconChevron } from '../../components/icons';
import s from './chat.module.css';

/**
 * Inline immutable ContextSnapshot viewer (M1-3).
 * Expands directly under an assistant message — no modals.
 * Honestly renders unread reasons, truncation ranges, and version drift.
 */
export function SnapshotView({
  snapshot,
  drift,
}: {
  snapshot: ContextSnapshot | undefined;
  drift: DriftReport;
}) {
  const [openExcerptId, setOpenExcerptId] = useState<string | null>(null);

  if (!snapshot) {
    return (
      <div className={s.snapshotPanel} data-snapshot-panel>
        <p className={s.snapshotEmpty}>
          No snapshot captured on this older message.
        </p>
      </div>
    );
  }

  const time = new Date(snapshot.capturedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={s.snapshotPanel} data-snapshot-panel>
      <div className={s.snapshotHead}>
        <span className={s.snapshotTitle}>Context snapshot</span>
        <span className={s.snapshotMeta}>
          {time} · {formatChars(snapshot.budget.used)} / {formatChars(snapshot.budget.limit)} chars
        </span>
      </div>

      {snapshot.entries.length === 0 ? (
        <p className={s.snapshotEmpty}>No sources were bound when this message was sent.</p>
      ) : (
        <ul className={s.snapshotList}>
          {snapshot.entries.map((entry, idx) => {
            const key = `${entry.sourceId}-${idx}`;
            const driftItem = drift.items.find((d) => d.sourceId === entry.sourceId);
            const hasExcerpt = entry.excerpt.length > 0;
            const expanded = openExcerptId === key;

            return (
              <li key={key} className={s.snapshotItem} data-drifted={driftItem ? true : undefined}>
                <div className={s.snapshotRow}>
                  <span className={s.snapshotKind}>{entry.kind}</span>
                  <span className={s.snapshotName} title={entry.name}>
                    {entry.name}
                  </span>
                  <span className={s.snapshotVersion}>
                    {entry.sourceVersion}
                    {driftItem ? (
                      <span className={s.snapshotDrift}> → {driftItem.currentVersion}</span>
                    ) : null}
                  </span>
                  {hasExcerpt ? (
                    <button
                      type="button"
                      className={s.snapshotToggle}
                      aria-expanded={expanded}
                      onClick={() => setOpenExcerptId(expanded ? null : key)}
                    >
                      <IconChevron size={11} dir={expanded ? 'down' : 'right'} />
                      <span>Excerpt</span>
                    </button>
                  ) : null}
                </div>

                {entry.truncated && entry.truncationReason ? (
                  <p className={s.snapshotNote}>Trimmed: {entry.truncationReason}</p>
                ) : null}
                {entry.unreadReason ? (
                  <p className={s.snapshotNote}>Not read: {entry.unreadReason}</p>
                ) : null}
                {expanded && hasExcerpt ? (
                  <pre className={s.snapshotExcerpt}>{entry.excerpt}</pre>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
